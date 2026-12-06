import { readerCardNo, redrawnCoverFor } from '@/research/redrawnCovers'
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

/**
 * 音乐馆正式发布目录：只有现在真的能播放的歌。
 *
 * 这是音乐馆最重要的一条业务规则：音乐馆不是采集目录，用户进来看到
 * 的应该是整理完成、能直接欣赏的作品。只有名字、只有书目条目、只有
 * 第三方播放链接，都不算数。
 *
 * 派生规则与 `audible` 完全一致 —— 一条真实录音，能从外部取到，不是
 * 程序合成的音型，也不是没有旋律的念白。
 */
export interface PublishedSong extends SongForReaders {
  /** 封面图路径 */
  cover?: string
  coverAlt?: string
  /** 卡片右上角的藏书编号 */
  cardNo?: string
  /** 演唱者 */
  artist?: string
  /** 音频时长 */
  duration?: string
  /** 词曲作者 */
  credits?: string
  /** 所属专题，用于分类 */
  specialtyGroups: string[]
}

function toPublishedSong(song: SongKnowledge): PublishedSong {
  const redraw = redrawnCoverFor(song.specialtyId)
  return {
    ...toReaderSong(song),
    cover: redraw?.cover ?? song.cover,
    coverAlt: redraw?.coverAlt ?? song.coverAlt,
    cardNo: redraw?.cardNo ?? readerCardNo(song.specialtyId),
    artist: song.author,
    duration: song.durationLabel,
    credits: song.clue?.credits,
    specialtyGroups: song.specialties.map((item) => item.id),
  }
}

/** 正式发布目录。目录页、首页、收藏页都从这里取数。 */
export const publishedSongs: PublishedSong[] = allSongs
  .filter((song) => song.versions.length > 0)
  .map(toPublishedSong)

export function publishedSongBySlug(slug: string): PublishedSong | undefined {
  return publishedSongs.find((song) => song.slug === slug)
}

/**
 * 分类只列真正有内容的项目。
 *
 * 每首歌只进一个主分类，避免切换分类时重复计数。传统童谣与校园经典
 * 只认策展资料中明确写出的类型，不根据歌名或年代猜测；世界经典优先于
 * 中国经典，但已经被明确标为传统童谣的作品留在传统童谣里。
 */
export interface SongCategory {
  id: string
  name: string
  songs: PublishedSong[]
}

export const publishedCategories: SongCategory[] = (() => {
  const traditional = publishedSongs.filter((song) => song.type?.includes('传统童谣'))
  const traditionalSlugs = new Set(traditional.map((song) => song.slug))
  const campus = publishedSongs.filter((song) =>
    !traditionalSlugs.has(song.slug) && song.type?.includes('校园'))
  const campusSlugs = new Set(campus.map((song) => song.slug))
  const world = publishedSongs.filter((song) =>
    !traditionalSlugs.has(song.slug)
    && !campusSlugs.has(song.slug)
    && song.specialtyGroups.includes('world'))
  const assigned = new Set([...traditionalSlugs, ...campusSlugs, ...world.map((song) => song.slug)])
  const china = publishedSongs.filter((song) => !assigned.has(song.slug))

  return [
    { id: 'all', name: '全部歌曲', songs: publishedSongs },
    { id: 'china', name: '中国经典', songs: china },
    { id: 'traditional', name: '传统童谣', songs: traditional },
    { id: 'campus', name: '校园经典', songs: campus },
    { id: 'world', name: '世界经典', songs: world },
  ].filter((item) => item.id === 'all' || item.songs.length > 0)
})()
