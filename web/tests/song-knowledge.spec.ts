import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SongView from '../src/views/SongView.vue'
import { createAppRouter } from '../src/router'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'
import {
  allSongs,
  playableSongs,
  songBySlug,
  songByTitle,
  songCredit,
  songEra,
  songsWithLyrics,
  songsWithScore,
} from '../src/research/songKnowledge'

async function mountSong(slug: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/songs/${slug}`)
  await router.isReady()
  const wrapper = mount(SongView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('song knowledge layer', () => {
  it('merges every data layer into one object per song', () => {
    const song = songBySlug('CN-C01')

    expect(song).toBeDefined()
    expect(song?.title).toBe('让我们荡起双桨')
    // 唱
    expect(song?.author).toContain('中央人民广播电台少年广播合唱团')
    expect(song?.durationLabel).toBeTruthy()
    // 词
    expect(song?.lyrics?.[0]).toContain('让我们荡起双桨')
    // 谱
    expect(song?.score).toContain('CN-C01-score.svg')
    expect(song?.scoreReferences?.length).toBeGreaterThan(0)
    // 封面
    expect(song?.cover).toContain('CN-C01-cover.svg')
  })

  it('gives every song a unique slug and resolves it back', () => {
    const slugs = allSongs.map((song) => song.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const song of allSongs) {
      expect(songBySlug(song.slug)).toBe(song)
    }
  })

  it('counts the knowledge we actually hold', () => {
    // 58 recordings collapse into 57 songs because two recordings share a
    // title; the knowledge layer groups by song, not by file.
    expect(playableSongs.length).toBe(57)
    expect(songsWithLyrics.length).toBe(14)
    expect(songsWithScore.length).toBe(14)
  })

  it('reads the published origin of a song out of the 500-song catalogue', () => {
    const song = songBySlug('CN-C01')!

    expect(song.clue?.background).toBe('1955年电影歌曲')
    expect(song.clue?.credits).toBe('乔羽词、刘炽曲')
    expect(song.clue?.year).toBe('1955 年')
    expect(song.clue?.sourceLine).toBeGreaterThan(0)
  })

  it('never invents an era', () => {
    // Recorded in the published highlights table: the year is real.
    expect(songEra(songByTitle('让我们荡起双桨')!)).toBe('1955 年')

    // 一分钱 is in neither the 219-entry catalogue nor the highlights table,
    // and its archive note carries no year. The era line says so rather than
    // borrowing a year from a recording press date.
    const song = songByTitle('一分钱')!
    expect(song.clue).toBeUndefined()
    expect(song.years).toHaveLength(0)
    expect(songEra(song)).toBe('年代待考')
  })

  it('falls back to the recorded credit instead of inventing one', () => {
    const song = songByTitle('一分钱')!
    expect(songCredit(song)).toBeTruthy()
    expect(songCredit(song)).not.toContain('undefined')
  })
})

describe('song detail page', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    useAudioPlayer().closePlayer()
  })

  it('tells one song in four parts: sing, words, score, origin', async () => {
    const wrapper = await mountSong('CN-C01')

    const sections = wrapper.findAll('.song-section h2').map((heading) => heading.text())
    expect(sections).toEqual(['唱', '词', '谱', '来历'])

    expect(wrapper.find('.song-section .song-version__author').text()).toContain('中央人民广播电台少年广播合唱团')
    expect(wrapper.findAll('.song-lyrics__lines p').length).toBeGreaterThan(10)
    expect(wrapper.find('.song-score__scroll img').attributes('src')).toContain('CN-C01-score.svg')
    // The origin section leads with the published description and cites the
    // catalogue row it came from.
    expect(wrapper.find('.song-origin__lead').text()).toBe('1955年电影歌曲')
    expect(wrapper.find('.song-origin__facts').text()).toContain('乔羽词、刘炽曲')
    expect(wrapper.find('.song-origin__facts').text()).toContain('第 6 节 L')
    wrapper.unmount()
  })

  it('keeps the verification paperwork in the source section, out of the story', async () => {
    const wrapper = await mountSong('CN-C01')

    const sources = wrapper.find('details.song-sources')
    expect(sources.exists()).toBe(true)
    expect(sources.text()).toContain('SHA-256')
    expect(sources.text()).toContain('研究边界')

    // The four knowledge sections must not carry the audit fields.
    const story = wrapper.findAll('.song-section').map((section) => section.text()).join(' ')
    expect(story).not.toContain('SHA-256')
    expect(story).not.toContain('待核验')
    wrapper.unmount()
  })

  it('lets a song without a recording in, and says so plainly', async () => {
    const wrapper = await mountSong('V1-001')

    expect(wrapper.find('h1').text()).toBe('小老鼠上灯台')
    expect(wrapper.find('.song-actions__pending').text()).toBe('录音待补')
    expect(wrapper.find('.song-section').text()).toContain('还没有收录录音')
    expect(wrapper.findAll('.song-section')[1].text()).toContain('歌词还没有逐字录进来')
    expect(wrapper.find('.song-origin').text()).toContain('原文出处')
    wrapper.unmount()
  })

  it('sends the recording to the shared player', async () => {
    const wrapper = await mountSong('CN-C01')

    await wrapper.find('.song-version .play-button').trigger('click')
    await flushPromises()

    const track = useAudioPlayer().selectedTrack.value
    expect(track?.source).toBe('/audio/CN-C01-original.mp3')
    expect(track?.title).toBe('让我们荡起双桨')
    wrapper.unmount()
  })

  it('offers a way forward instead of a dead end', async () => {
    const wrapper = await mountSong('no-such-song')

    expect(wrapper.find('h1').text()).toBe('没找到这首歌')
    expect(wrapper.findAll('.song-missing__list a').length).toBeGreaterThan(0)
    expect(wrapper.find('.song-missing a.button').attributes('href')).toBe('/music/catalog')
    wrapper.unmount()
  })
})
