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
  /** Stable URL slug: the recording id when one exists, otherwise the catalogue id. */
  slug: string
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

function buildSong(title: string): SongKnowledge {
  const recording = researchSamples.find((sample) => sample.workTitle === title)
  const entries = catalogEntries.filter((entry) => entry.title === title)
  const specialty: SpecialtyWork | undefined = specialtyCatalog.find((work) => work.title === title)
  const links = audioSourceLinks.filter((link) => link.title === title)
  const documents = researchDocuments.filter((document) => document.workTitles.includes(title))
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

  const slug = recording?.id ?? entries[0]?.id ?? `T-${title}`

  return {
    slug,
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
    cover: recording?.materials.cover,
    coverAlt: recording?.materials.coverAlt,
    notes,
    specialties: specialty
      ? specialty.specialties.map((id) => getSpecialty(id)).filter((item): item is SpecialtyDefinition => Boolean(item))
      : [],
    audioLinks: links,
    documents,
    catalogEntries: entries,
  }
}

/** Every song the library knows about, in one list. */
export const allSongs: SongKnowledge[] = (() => {
  const titles = new Set<string>()
  for (const sample of researchSamples) titles.add(sample.workTitle)
  for (const entry of catalogEntries) titles.add(entry.title)
  const songs = [...titles].map(buildSong)
  return songs.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'))
})()

const bySlug = new Map(allSongs.map((song) => [song.slug, song]))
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
export function songEra(song: SongKnowledge): string {
  if (song.clue?.year) return song.clue.year
  if (song.years.length) return song.years[0]
  if (song.eraRanges.length) return song.eraRanges[0]
  return '年代待考'
}
