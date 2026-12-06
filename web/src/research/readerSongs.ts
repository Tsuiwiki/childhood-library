import { allSongs, songEra, type SongKnowledge } from '@/research/songKnowledge'

/**
 * What a reader sees about a song.
 *
 * The knowledge layer behind the site knows a lot about curation: which
 * batch a recording came from, whether a right has been checked, which
 * state a song is in. None of that belongs on a page a child opens to
 * listen to a song.
 *
 * This module is the boundary. It takes the songs the library knows and
 * hands back only what a reader can be told: the name of the song, one
 * line of its words, when it was written, where it comes from, whether it
 * can be heard right now, and the story behind it.
 *
 * Nothing is invented here. A field stays absent when no layer records
 * it, so a song without words simply shows no line of words rather than
 * a placeholder.
 */
export interface SongForReaders {
  /** The id the song's page lives under. */
  slug: string
  /** The name of the song. */
  title: string
  /** The first line of the words, when the words are recorded. */
  lyricLine?: string
  /** When the song was written, e.g. "1955 年" or "1900—1948". */
  era: string
  /** Where the song comes from, e.g. "中国" or "英语地区". */
  region?: string
  /** Whether a real recording can be played right now. */
  audible: boolean
  /** Whether the words are recorded, line by line. */
  hasWords: boolean
  /** Whether a readable score exists. */
  hasScore: boolean
  /** The story behind the song - the curatorial note's opening sentence. */
  story?: string
  /** What kind of song it is, e.g. "游戏歌". */
  type?: string
  /** The published catalogue id, when the song is in the catalogue. */
  catalogId?: string
  /** The curatorial id, when the song is in the curatorial archive. */
  specialtyId?: string
}

/**
 * The name of a song, without the qualifier that curates it.
 *
 * The archive calls a song "月光光（闽南及南方地区异文）" - the qualifier
 * says which version the archive is talking about. A reader looking for
 * the song is looking for "月光光". The qualifier still has a home: it
 * is the type line and the story, not the name in the list.
 */
const TRAILING_QUALIFIER = /（[^）]*）\s*$/

export function readerTitle(title: string): string {
  const trimmed = title.replace(TRAILING_QUALIFIER, '').trim()
  return trimmed || title
}

function toReaderSong(song: SongKnowledge): SongForReaders {
  const catalogId = song.catalogEntries[0]?.id
  return {
    slug: song.slug,
    title: readerTitle(song.title),
    lyricLine: song.lyrics?.[0],
    era: songEra(song),
    region: song.regions[0],
    audible: song.versions.length > 0,
    hasWords: Boolean(song.lyrics?.length),
    hasScore: Boolean(song.score),
    story: song.notes[0],
    type: song.types[0],
    catalogId,
    specialtyId: song.specialtyId,
  }
}

/**
 * Every song, in the shape a reader sees it.
 *
 * Derived once, here, so that no view has to work out for itself what a
 * reader may and may not be shown.
 */
export const readerSongs: SongForReaders[] = allSongs.map(toReaderSong)

/** The songs that can be played right now. */
export const audibleSongs: SongForReaders[] = readerSongs.filter((song) => song.audible)

/** Songs that carry a line of words. */
export const songsWithWords: SongForReaders[] = readerSongs.filter((song) => song.hasWords)

/** Songs that carry a readable score. */
export const songsWithScore: SongForReaders[] = readerSongs.filter((song) => song.hasScore)

export function readerSongBySlug(slug: string): SongForReaders | undefined {
  return readerSongs.find((song) => song.slug === slug)
}
