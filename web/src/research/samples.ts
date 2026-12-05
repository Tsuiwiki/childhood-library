import type { AudioPlayerTrack } from '@/components/ClAudioPlayer.vue'
import sampleRecords from '../../../design-demos/audio/samples.json'

export interface ScoreReference {
  title: string
  url: string
  note?: string
}

export interface ResearchMaterials {
  cover: string
  coverAlt: string
  lyrics?: string[]
  lyricsTitle?: string
  lyricsNote?: string
  score?: string
  scoreSource?: string
  scoreTitle?: string
  scoreNote?: string
  scoreReferences?: ScoreReference[]
}

export interface ResearchVersion {
  file: string
  workTitle: string
  kind: string
  sampleType?: 'internal' | 'generated' | 'open'
  attribution: string
  license: string
  author?: string
  sourceTitle?: string
  sourcePage?: string
  sourceDate?: string
  downloadedFile?: string
  downloadedFormat?: string
  /** The upstream file before any server-side transcode, when one exists. */
  originalFile?: string
  /** The id of the track on the source platform, when the source exposes one. */
  sourceTrackId?: string
  deliveryNote?: string
  licenseUrl?: string
  licenseNote?: string
  sourceUsageStatement?: string
  sourceUsageStatementCheckedOn?: string
  retrievedOn?: string
  bytes?: number
  sha256?: string
  changes?: string
  durationLabel?: string
  versionLabel?: string
  versionNote?: string
}

export type ResearchStatuses = {
  research_status: 'reviewed' | 'researching'
  rights_status: 'pending' | 'verified'
  quality_status: 'unreviewed' | 'suitable'
  access_method: 'source_link' | 'licensed_media' | 'own_original'
  publication_status: 'draft' | 'published'
}

/** Derive conservative, per-recording states from the curated evidence fields. */
export function statusesForVersion(version: ResearchVersion): ResearchStatuses {
  const original = version.sampleType === 'generated' || version.sampleType === 'open'
  const licensed = version.sampleType === 'open' && Boolean(version.licenseUrl)
  return {
    research_status: version.sourcePage ? 'reviewed' : 'researching',
    rights_status: original ? 'verified' : 'pending',
    quality_status: version.sampleType === 'generated' ? 'unreviewed' : 'suitable',
    access_method: original ? (licensed ? 'licensed_media' : 'own_original') : 'source_link',
    // This repository is a research prototype; no item is asserted as published.
    publication_status: 'draft',
  }
}

/** Reject dangling imported assets and malformed evidence links before rendering. */
export function validateResearchSamples(
  samples: ResearchSample[],
  exists: (path: string) => boolean,
): string[] {
  const errors: string[] = []
  for (const sample of samples) {
    const assets = [sample.file, sample.materials.cover, sample.materials.score, sample.materials.scoreSource]
      .filter((path): path is string => Boolean(path))
    for (const path of assets) if (!exists(path)) errors.push(`${sample.id}: missing asset ${path}`)
    for (const version of [sample, ...(sample.variants ?? [])]) {
      if (version.sourcePage && !/^https?:\/\//i.test(version.sourcePage)) errors.push(`${sample.id}: invalid source URL`)
    }
    for (const reference of sample.materials.scoreReferences ?? []) {
      if (!/^https?:\/\//i.test(reference.url)) errors.push(`${sample.id}: invalid score source URL`)
    }
  }
  return errors
}

export interface ResearchSample extends ResearchVersion {
  id: string
  materials: ResearchMaterials
  variants?: ResearchVersion[]
}

// One checked-in research source; no copied JSON and no invented detail fields.
export const researchSamples = sampleRecords as ResearchSample[]

export function sampleCategory(sample: ResearchVersion): 'internal' | 'generated' | 'open' {
  return sample.sampleType ?? 'open'
}

/**
 * Is this a program-synthesised demonstration clip rather than a real
 * recording of the song?
 *
 * The `sampleType` field cannot answer this on its own: eight of the
 * generated files were filed as "open" because their licence text was CC0,
 * even though no external audio was ever fetched for them. The reliable
 * signal is provenance, not the label - a real recording always points at
 * an audio file that came from somewhere else (a download URL, a source
 * track id, or an original upload), while a synthesised clip only carries
 * the local generator's own fingerprint.
 *
 * The two tests are deliberately independent: `hasExternalSource` checks
 * provenance, `GENERATED_FINGERPRINTS` checks the generator's own wording.
 * They agree on every record in the current data set, and the unit tests
 * assert that they never disagree, so a future record that is mislabelled
 * one way is still caught the other way.
 */
const GENERATED_FINGERPRINTS = [
  /程序合成/,
  /由\s*build_china_library\.py\s*生成/,
  /本地生成的原创/,
  /生成全新音型/,
  /未引用外部录音/,
  /原创播放示范/,
]

/** Does this version point at audio that was fetched from an outside source? */
export function hasExternalSource(version: ResearchVersion): boolean {
  return Boolean(version.downloadedFile || version.originalFile || version.sourceTrackId)
}

/**
 * True when the audio was produced by the prototype's own synthesiser
 * instead of being recorded by someone.
 *
 * These clips are not the song: they carry no melody of the work and no
 * voice. They exist only so a card can be exercised, so they must never be
 * presented as a listening version of the song.
 */
export function isGeneratedClip(version: ResearchVersion): boolean {
  if (version.sampleType === 'generated') return true
  const wording = [version.kind, version.attribution, version.deliveryNote, version.changes, version.sourceTitle]
    .filter(Boolean)
    .join(' | ')
  return GENERATED_FINGERPRINTS.some((pattern) => pattern.test(wording))
}

/**
 * A version worth putting in front of a reader: a real recording of the
 * song, with something to listen to.
 *
 * "Real" is not enough on its own - a recitation with no melody, and a toy
 * music box playing someone else's tune, are both genuine recordings but
 * neither is a version of the song you can hear sung. Those are kept in the
 * record and described honestly, but they are not offered as the song's
 * listening version.
 */
export function isListeningVersion(version: ResearchVersion): boolean {
  if (isGeneratedClip(version)) return false
  if (!hasExternalSource(version)) return false
  const wording = [version.kind, version.attribution, version.deliveryNote, version.changes, version.versionNote]
    .filter(Boolean)
    .join(' | ')
  return !/音效|朗诵|诵读|念诵|口述|口白|无旋律|非歌曲演唱/.test(wording)
}

/** Samples whose audio may be shown to a reader as a listening version. */
export function listeningSamples(samples: ResearchSample[]): ResearchSample[] {
  return samples.filter((sample) => isListeningVersion(sample))
}

/** Every version of a sample that may be shown to a reader. */
export function listeningVersions(sample: ResearchSample): ResearchVersion[] {
  return [sample, ...(sample.variants ?? [])].filter((version) => isListeningVersion(version))
}

export function sourceLabel(sample: ResearchVersion): string {
  const category = sampleCategory(sample)
  if (category === 'internal') return '内部经典录音 · 权利待核验'
  if (category === 'generated') return '原创播放示范 · 非原曲'
  return '开放许可 / 原创示范'
}

export function actionLabel(sample: ResearchVersion): string {
  const category = sampleCategory(sample)
  if (category === 'internal') return '播放经典原声'
  if (category === 'generated') return '播放原创示范'
  return '试听歌曲示例'
}

export function rightsNote(sample: ResearchVersion): string {
  const category = sampleCategory(sample)
  if (category === 'internal') {
    return '本条目提供经典人声录音供内部研究与原型试听；歌词、谱面按资料卡实际状态展示。词曲、表演及具体录音 / 片段权利待核验，不属于开放许可素材，不得据此公开发布。'
  }
  if (category === 'generated') {
    return '此音频是项目程序合成的原创播放示范，不是本曲旋律或歌曲录音；CC0 许可仅覆盖该新音频，不改变词曲、歌词和其他录音的权利状态。'
  }
  return '本示例仅覆盖上述具体音频和原创素材，不改变作品目录状态；传统歌词按所标地域版本与来源整理，公开发布前仍须复核。'
}

export function toPlayerTrack(version: ResearchVersion, work: ResearchSample): AudioPlayerTrack {
  return {
    id: work.id,
    title: work.workTitle,
    source: `/audio/${version.file}`,
    kicker: `${sourceLabel(version)} · ${version.license}`,
    fileLabel: `${version.kind} · ${version.attribution}`,
    kind: 'sample',
  }
}

export function assetUrl(path: string): string {
  return `/${path.replace(/^\/+/, '')}`
}

export function externalUrl(value?: string): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null
  } catch {
    return null
  }
}

export function formatBytes(value?: number): string {
  if (value === undefined) return '文件大小待核验'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}
