import { audioSourceLinks, type AudioLinkRecord } from '@/research/audioLinks'
import { catalogEntries, type CatalogEntry, type CatalogVolume } from '@/research/catalog'
import { clueForTitle, type CatalogClue } from '@/research/catalogClues'
import { researchDocuments, type ResearchDocument } from '@/research/documents'
import {
  listeningVersions,
  researchSamples,
  type ResearchSample,
  type ResearchVersion,
  type ScoreReference,
} from '@/research/samples'
import {
  getSpecialty,
  specialtyCatalog,
  type SpecialtyDefinition,
  type SpecialtyWork,
} from '@/research/specialties'

/**
 * One song, assembled from every data layer that mentions it.
 *
 * The site is a knowledge library about songs, not a status board about
 * curation. This module is the single place where "a song" is defined, so
 * every view talks about the same object: what it sounds like, what its
 * words are, what its score looks like, and where it came from.
 *
 * Nothing here invents content. A field stays absent when no layer records
 * it; the views are responsible for saying so honestly rather than filling
 * the gap with a placeholder.
 */
export interface SongKnowledge {
  /** Stable URL slug: the catalogue id when one exists, otherwise the curatorial id. */
  slug: string
  /**
   * Other ids this song answers to. A song can be reached through its
   * recording id and through its curatorial id as well, and both of those
   * links have been published, so both keep working.
   */
  aliases: string[]
  title: string
  /** The published description of the song - year context, genre, lyricist, composer. */
  clue?: CatalogClue
  /** Explicit creation years found in the catalogue highlights or archive notes. */
  years: string[]
  /** Catalogue volume eras, e.g. "1900—1948". */
  eraRanges: string[]
  volumes: CatalogVolume[]
  /** Where the song comes from, e.g. 中国 / 英语地区 / 多地区. */
  regions: string[]
  /** How the song is played, e.g. 游戏歌 / 摇篮曲 / 动物童谣. */
  types: string[]
  recording?: ResearchSample
  /**
   * The version a reader may actually hear. When the library holds only a
   * synthesised clip or a melody-less recitation, this stays undefined and
   * the song is presented as having no listening version yet.
   */
  listening?: ResearchVersion
  versions: ResearchVersion[]
  attribution?: string
  author?: string
  kind?: string
  durationLabel?: string
  deliveryNote?: string
  lyrics?: string[]
  lyricsTitle?: string
  lyricsNote?: string
  score?: string
  scoreSource?: string
  scoreTitle?: string
  scoreNote?: string
  scoreReferences?: ScoreReference[]
  cover?: string
  coverAlt?: string
  /** Curatorial sentences recorded for this song, used as the origin section. */
  notes: string[]
  /** The curatorial id, when the song is in the curatorial archive. */
  specialtyId?: string
  specialties: SpecialtyDefinition[]
  audioLinks: AudioLinkRecord[]
  documents: ResearchDocument[]
  catalogEntries: CatalogEntry[]
}

const YEAR_PATTERN = /((?:1[89]|20)\d{2})\s*年/

function splitSentences(text: string): string[] {
  return text
    .split(/[；;\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function collectYears(text: string): string[] {
  const years: string[] = []
  for (const sentence of splitSentences(text)) {
    const match = sentence.match(YEAR_PATTERN)
    if (match) years.push(match[0])
  }
  return years
}

/**
 * The first sentence of an archive note is the readable part; the trailing
 * clauses are about rights and verification. We keep the note whole in the
 * data layer and let the view show the readable half, with the full note
 * still available in the source section.
 */
export function readableNote(note: string): string {
  return splitSentences(note)[0] ?? note
}

/**
 * One row of the song universe.
 *
 * The library knows about a song through up to three layers that do not
 * share one identifier: the curatorial archive (CN-/EN- ids), the
 * recordings (the same numbering) and the published 500-song catalogue
 * (V1-/V4- ids). The title is the only thing that crosses between them,
 * so the universe is assembled on the title and the ids are attached
 * afterwards.
 */
interface SongRow {
  /** The curated or catalogue title - the name a reader sees. */
  title: string
  catalogEntry?: CatalogEntry
  specialty?: SpecialtyWork
  recording?: ResearchSample
}

const sampleById = new Map(researchSamples.map((sample) => [sample.id, sample]))

/**
 * The cover file that belongs to a curatorial id.
 *
 * Every curatorial entry has an illustration, whether or not a recording
 * was ever found for it, so the cover is looked up by the curatorial id
 * rather than borrowed from whichever recording happened to turn up.
 */
export function coverPathFor(id: string): string {
  return `song-assets/${id}-cover.svg`
}

/**
 * Attach a recording to a row.
 *
 * By id first: the curatorial archive and the recording list share one
 * numbering, so the id is the reliable link. The title is only a
 * fallback, because a recording's own title may carry a collection-time
 * suffix - "月光光（广府四句短版）" - that the curated title does not have.
 */
function recordingFor(row: SongRow): ResearchSample | undefined {
  if (row.specialty) {
    const byId = sampleById.get(row.specialty.id)
    if (byId) return byId
  }
  if (row.catalogEntry) {
    const byId = sampleById.get(row.catalogEntry.id)
    if (byId) return byId
  }
  return researchSamples.find((sample) => sample.workTitle === row.title)
}

function buildSong(row: SongRow): SongKnowledge {
  const { title, specialty } = row
  const recording = row.recording
  const entries = catalogEntries.filter((entry) => entry.title === title)
  const links = audioSourceLinks.filter((link) => link.title === title)
  const documents = researchDocuments.filter(
    (document) =>
      document.workTitles.includes(title) ||
      (recording ? document.workTitles.includes(recording.workTitle) : false),
  )
  const clue = clueForTitle(title)
  // Only versions a reader may actually hear are listed. A program
  // synthesised clip, a recitation with no melody, and a toy box playing
  // someone else's tune are kept in the record but never offered as this
  // song's listening version - they are not the song.
  const versions: ResearchVersion[] = recording ? listeningVersions(recording) : []
  const listening = versions[0]
  const notes = specialty?.note ? splitSentences(specialty.note) : []

  // A creation year comes from the published catalogue entry or from the
  // curatorial note. Years that appear inside an audio link describe when a
  // *recording* was pressed, not when the song was written, so they stay out
  // of the era line and remain part of the version trail instead.
  const years: string[] = []
  if (clue?.year) years.push(clue.year)
  for (const note of notes) years.push(...collectYears(note))

  // The published catalogue owns the id when it has one, so a song that
  // appears in both the catalogue and the curatorial archive keeps the
  // link that was already published for it.
  const slug = row.catalogEntry?.id ?? specialty?.id ?? recording?.id ?? `T-${title}`
  const aliases = [recording?.id, specialty?.id, row.catalogEntry?.id].filter(
    (id): id is string => Boolean(id) && id !== slug,
  )
  const cover = recording?.materials.cover ?? (specialty ? coverPathFor(specialty.id) : undefined)
  const coverAlt =
    recording?.materials.coverAlt ?? (specialty ? `《${specialty.title}》原创主题封面` : undefined)

  return {
    slug,
    aliases,
    title,
    clue,
    years: [...new Set(years)],
    eraRanges: [...new Set(entries.map((entry) => entry.era))],
    volumes: [...new Set(entries.map((entry) => entry.volume))],
    regions: specialty?.region ? [specialty.region] : [],
    types: specialty?.type ? [specialty.type] : [],
    recording,
    listening: versions[0],
    versions,
    // The credit, the performer and the running time describe the audio a
    // reader can hear, so they come from the listening version. When there
    // is none, they stay empty rather than crediting a synthesised clip.
    attribution: listening?.attribution,
    author: listening?.author,
    kind: listening?.kind,
    durationLabel: listening?.durationLabel,
    deliveryNote: listening?.deliveryNote,
    lyrics: recording?.materials.lyrics,
    lyricsTitle: recording?.materials.lyricsTitle,
    lyricsNote: recording?.materials.lyricsNote,
    score: recording?.materials.score,
    scoreSource: recording?.materials.scoreSource,
    scoreTitle: recording?.materials.scoreTitle,
    scoreNote: recording?.materials.scoreNote,
    scoreReferences: recording?.materials.scoreReferences,
    cover,
    coverAlt,
    notes,
    specialtyId: specialty?.id,
    specialties: specialty
      ? specialty.specialties.map((id) => getSpecialty(id)).filter((item): item is SpecialtyDefinition => Boolean(item))
      : [],
    audioLinks: links,
    documents,
    catalogEntries: entries,
  }
}

/**
 * Every song the library knows about, in one list.
 *
 * The universe is the union of the published catalogue and the curatorial
 * archive, joined on the title: 218 distinct catalogue songs plus 101
 * curatorial songs that the catalogue does not list. A song appears once,
 * with every layer it is recorded in attached to it.
 */
export const allSongs: SongKnowledge[] = (() => {
  const rows: SongRow[] = []
  const byTitle = new Map<string, SongRow>()

  // The catalogue comes first: when a song is in both the catalogue and the
  // curatorial archive, the catalogue row owns the id the site links to.
  for (const entry of catalogEntries) {
    if (byTitle.has(entry.title)) continue
    const row: SongRow = { title: entry.title, catalogEntry: entry }
    byTitle.set(entry.title, row)
    rows.push(row)
  }
  for (const work of specialtyCatalog) {
    const existing = byTitle.get(work.title)
    if (existing) {
      existing.specialty = work
    } else {
      const row: SongRow = { title: work.title, specialty: work }
      byTitle.set(work.title, row)
      rows.push(row)
    }
  }
  for (const row of rows) row.recording = recordingFor(row)

  return rows.map(buildSong).sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'))
})()

const bySlug = new Map<string, SongKnowledge>()
for (const song of allSongs) bySlug.set(song.slug, song)
// A published link may name any of the song's ids; they all lead to the
// same song.
for (const song of allSongs) {
  for (const alias of song.aliases) if (!bySlug.has(alias)) bySlug.set(alias, song)
}
const byTitle = new Map(allSongs.map((song) => [song.title, song]))

export function songBySlug(slug: string): SongKnowledge | undefined {
  return bySlug.get(slug)
}

export function songByTitle(title: string): SongKnowledge | undefined {
  return byTitle.get(title)
}

/** Songs that actually have audio to play. */
export const playableSongs: SongKnowledge[] = allSongs.filter((song) => song.versions.length > 0)

/** Songs whose words are transcribed line by line. */
export const songsWithLyrics: SongKnowledge[] = allSongs.filter((song) => Boolean(song.lyrics?.length))

/** Songs that carry a readable score. */
export const songsWithScore: SongKnowledge[] = allSongs.filter((song) => Boolean(song.score))

/** The opening line of a song, for card previews. */
export function firstLyricLine(song: SongKnowledge): string | undefined {
  return song.lyrics?.[0]
}

/**
 * A one-line credit for a song: who sang it, who wrote it.
 * Falls back to the published credits, then the archive type.
 */
export function songCredit(song: SongKnowledge): string {
  if (song.attribution) return song.attribution
  if (song.clue?.credits) return song.clue.credits
  if (song.author) return song.author
  return song.types[0] ?? song.regions[0] ?? '演唱与词曲信息待补'
}

/**
 * Who wrote it, for a card line. The published catalogue credits come first;
 * otherwise the credit string is scanned for the part that names the
 * lyricist or composer, and the performer is only used as a last resort.
 */
export function songWriterCredit(song: SongKnowledge): string {
  if (song.clue?.credits) return song.clue.credits
  const parts = (song.attribution ?? '')
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
  const writer = parts.find((part) => /[词曲]/.test(part) && !/[演唱合唱团乐团团]/.test(part))
  if (writer) return writer
  if (song.author) return song.author
  return song.types[0] ?? song.regions[0] ?? '词曲信息待补'
}

/**
 * The era line: a published creation year when we have one, otherwise the
 * catalogue volume era. Never a guess.
 */
export function songEra(song: Pick<SongKnowledge, 'clue' | 'years' | 'eraRanges'>): string {
  if (song.clue?.year) return song.clue.year
  if (song.years.length) return song.years[0]
  if (song.eraRanges.length) return song.eraRanges[0]
  return '年代待考'
}
