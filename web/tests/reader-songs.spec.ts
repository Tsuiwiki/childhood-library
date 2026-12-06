import { describe, expect, it } from 'vitest'
import { catalogEntries } from '../src/research/catalog'
import { allSongs, playableSongs, songBySlug, songsWithLyrics, songsWithScore } from '../src/research/songKnowledge'
import { readerSongs, readerTitle } from '../src/research/readerSongs'

describe('the song universe', () => {
  it('holds every song once', () => {
    // The published catalogue lists 219 entries, of which two are the same
    // song (催眠歌), and the curatorial archive holds 105. Four songs are
    // in both: 小老鼠上灯台, 卖报歌, 读书郎 and 丢手绢. 218 + 101 = 319.
    expect(catalogEntries.length).toBe(219)
    expect(allSongs.length).toBe(319)
    expect(new Set(allSongs.map((song) => song.slug)).size).toBe(319)
  })

  it('never shows a reader the name we filed the song under', () => {
    // The recording list carries collection-time qualifiers - "月光光（广
    // 府四句短版）", "种瓜 · 原创播放示范（非原曲）". Those are ours, not
    // the reader's.
    for (const song of allSongs) {
      expect(song.title).not.toContain('原创播放示范')
      expect(song.title).not.toContain('采录本')
    }
    expect(readerTitle('月光光（闽南及南方地区异文）')).toBe('月光光')
    expect(readerTitle('小白兔白又白')).toBe('小白兔白又白')
  })

  it('keeps every published id working', () => {
    // A song may be reached through its catalogue id, its curatorial id or
    // its recording id. All of them lead to the same song.
    for (const slug of ['CN-C01', 'CN-C25', 'CN-C26', 'V1-001', 'V1-134']) {
      expect(songBySlug(slug)).toBeDefined()
    }
    // 小老鼠上灯台 is in both the catalogue and the archive.
    expect(songBySlug('V1-001')).toBe(songBySlug('CN-C26'))
    expect(songBySlug('V1-001')?.title).toBe('小老鼠上灯台')
  })

  it('counts the knowledge we actually hold', () => {
    expect(playableSongs.length).toBeGreaterThan(0)
    expect(songsWithLyrics.length).toBe(35)
    expect(songsWithScore.length).toBe(14)
    for (const song of playableSongs) {
      expect(song.versions.length).toBeGreaterThan(0)
      expect(song.listening).toBeDefined()
    }
  })
})

describe('the reader layer', () => {
  it('hands back one row per song, and no backstage fields', () => {
    expect(readerSongs.length).toBe(allSongs.length)
    for (const song of readerSongs) {
      expect(Object.keys(song).sort()).toEqual([
        'audible',
        'catalogId',
        'era',
        'hasScore',
        'hasWords',
        'lyricLine',
        'region',
        'slug',
        'specialtyId',
        'story',
        'title',
        'type',
      ])
    }
  })

  it('tells the truth about what can be heard', () => {
    const audible = readerSongs.filter((song) => song.audible)
    // Most of the library cannot be played yet. Saying so plainly is the
    // point; pretending otherwise is not allowed.
    expect(audible.length).toBeLessThan(readerSongs.length)
    for (const song of audible) {
      expect(song.slug).toBeTruthy()
    }
  })

  it('gives every song an era line and never invents one', () => {
    for (const song of readerSongs) {
      expect(song.era).toBeTruthy()
    }
    expect(readerSongs.find((song) => song.title === '一分钱')?.era).toBe('年代待考')
    expect(readerSongs.find((song) => song.title === '让我们荡起双桨')?.era).toBe('1955 年')
  })
})
