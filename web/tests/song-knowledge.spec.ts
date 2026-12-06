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
import {
  hasExternalSource,
  isGeneratedClip,
  isListeningVersion,
  researchSamples,
} from '../src/research/samples'

describe('the generated-clip judgement', () => {
  const everyVersion = researchSamples.flatMap((sample) => [sample, ...(sample.variants ?? [])])

  it('agrees with the provenance evidence on every record', () => {
    // Two independent tests: the generator's own wording, and whether the
    // record points at audio fetched from outside. They must never
    // contradict, so a record mislabelled one way is still caught the other.
    for (const version of everyVersion) {
      expect(isGeneratedClip(version)).toBe(!hasExternalSource(version))
    }
  })

  it('agrees with the sample type on every record except the mislabelled ones', () => {
    const mislabelled = everyVersion.filter((version) =>
      version.sampleType === 'open' && isGeneratedClip(version))
    // These eight were filed as "open" because their licence text was CC0,
    // even though no external audio was ever fetched for them.
    expect(mislabelled.map((version) => version.file).sort()).toEqual([
      'CN-C25.wav', 'CN-C26.wav', 'CN-C27.wav', 'CN-C28.wav', 'CN-C29.wav',
      'CN-T01.wav', 'CN-T02.wav', 'CN-T05.wav',
    ])
    expect(everyVersion.filter((version) => version.sampleType === 'generated').every((version) => isGeneratedClip(version))).toBe(true)
  })

  it('keeps every real recording with a melody', () => {
    const listening = everyVersion.filter((version) => isListeningVersion(version))
    expect(listening.length).toBeGreaterThan(0)
    for (const version of listening) {
      expect(isGeneratedClip(version)).toBe(false)
      expect(hasExternalSource(version)).toBe(true)
    }
  })
})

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
    // A song is a song whether or not a recording was ever found for it,
    // so the universe holds every one of them; only a real recording with
    // a melody counts as something to listen to. The prototype's own
    // synthesised clips and the melody-less recitations are never offered
    // as the song.
    expect(allSongs.length).toBe(319)
    expect(playableSongs.length).toBe(26)
    expect(songsWithLyrics.length).toBe(35)
    expect(songsWithScore.length).toBe(14)
  })

  it('never offers a synthesised clip as a listening version', () => {
    // CN-C25 is filed as "open" yet its audio came from the local
    // synthesiser, so the sample type alone cannot be the filter.
    const song = songBySlug('CN-C25')!
    expect(song).toBeDefined()
    expect(song.versions).toHaveLength(0)
    expect(song.listening).toBeUndefined()
    expect(playableSongs.some((item) => item.slug === 'CN-C25')).toBe(false)

    // A real recording keeps both its versions and its credit.
    const real = songBySlug('CN-C03')!
    expect(real.versions.length).toBeGreaterThan(0)
    expect(real.listening?.file).toBe('CN-C03-original.mp4')
    expect(real.attribution).toContain('王丹凤')
  })

  it('keeps a melody-less recitation out of the listening list', () => {
    // 数鸭子 is a genuine recording, but it is a recitation rather than a
    // sung version, so it is described honestly instead of being offered as
    // the song to listen to.
    const song = songByTitle('数鸭子')
    expect(song).toBeDefined()
    expect(song!.versions).toHaveLength(0)
    expect(song!.recording).toBeDefined()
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
    // The origin section leads with the published description and real places,
    // without exposing catalogue line numbers or research paperwork.
    expect(wrapper.find('.song-origin__lead').text()).toBe('1955年电影歌曲')
    expect(wrapper.find('.song-origin__facts').text()).toContain('乔羽词、刘炽曲')
    expect(wrapper.find('.song-origin__facts').text()).toContain('流传地区中国')
    expect(wrapper.find('.song-origin__facts').text()).not.toContain('研究目录')
    expect(wrapper.find('.song-origin__facts').text()).not.toContain('原文出处')
    wrapper.unmount()
  })

  it('keeps catalogue, recording source leads and verification paperwork off the page', async () => {
    const wrapper = await mountSong('CN-C01')

    expect(wrapper.find('section.song-sources').exists()).toBe(false)
    expect(wrapper.find('.song-version__time').text()).toContain('约 2 分 12 秒')
    expect(wrapper.text()).not.toContain('中国儿童歌曲百年经典')
    expect(wrapper.text()).not.toContain('收录于')
    expect(wrapper.text()).not.toContain('录音来自')
    expect(wrapper.text()).not.toContain('录音来源')
    expect(wrapper.text()).not.toContain('SHA-256')
    expect(wrapper.text()).not.toContain('研究边界')
    expect(wrapper.text()).not.toContain('采集日期')
    expect(wrapper.text()).not.toContain('待核验')
    expect(wrapper.text()).not.toContain('外部流传版本')
    expect(wrapper.text()).not.toContain('逐曲研究文档')
    wrapper.unmount()
  })

  it.each(['V4-080', 'CN-C26'])('does not publish a detail page without a real recording: %s', async (slug) => {
    const wrapper = await mountSong(slug)

    expect(wrapper.find('h1').text()).toBe('没找到这首歌')
    expect(wrapper.find('.song-page').exists()).toBe(false)
    expect(wrapper.find('.song-missing__list').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('录音待补')
    expect(wrapper.text()).not.toContain('待核验')
    wrapper.unmount()
  })

  it('omits a missing score instead of rendering a placeholder section, and shows the words', async () => {
    // Every published recording now has real lyric lines, but only some have
    // a score. Missing material still has to stay off the page entirely.
    expect(playableSongs.every((song) => (song.lyrics?.length ?? 0) > 0)).toBe(true)
    const noScore = playableSongs.find((song) => !song.score)
    expect(noScore).toBeDefined()
    const wrapper = await mountSong(noScore!.slug)

    const sections = wrapper.findAll('.song-section h2').map((heading) => heading.text())
    expect(sections).toContain('唱')
    expect(sections).toContain('词')
    expect(sections).not.toContain('谱')
    expect(wrapper.findAll('.song-lyrics__lines p')).toHaveLength(noScore!.lyrics!.length)
    expect(wrapper.text()).not.toContain('待补')
    expect(wrapper.text()).not.toContain('待核')
    expect(wrapper.text()).not.toContain('时长待核')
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
