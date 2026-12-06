import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import MusicView from '../src/views/MusicView.vue'
import ResearchHallView from '../src/views/ResearchHallView.vue'
import SpecialtyView from '../src/views/SpecialtyView.vue'
import SongView from '../src/views/SongView.vue'
import { createAppRouter } from '../src/router'
import { hallGroups, hallRecords, hallStats } from '../src/research/library'
import { publishedSongs } from '../src/research/readerSongs'
import { specialtyCount, specialtyDefinitions, specialtyRecordingCount, specialtyWorks } from '../src/research/specialties'

async function routerAt(path: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return router
}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.classList.remove('dialog-open', 'audio-player-open')
  document.body.innerHTML = ''
  window.history.replaceState({}, '', '/')
})

describe('museum research data', () => {
  it('keeps all 160 story and poetry records in their original groups', () => {
    expect(hallRecords('story')).toHaveLength(100)
    expect(hallRecords('poetry')).toHaveLength(60)
    expect(hallGroups('story')).toHaveLength(9)
    expect(hallGroups('poetry')).toHaveLength(10)
    expect(hallStats('story')).toEqual({ total: 100, groups: 9, works: 85, special: 15 })
    expect(hallStats('poetry')).toEqual({ total: 60, groups: 10, works: 48, special: 12 })
    expect(new Set([...hallRecords('story'), ...hallRecords('poetry')].map((record) => record.id)).size).toBe(160)
  })

  it('derives all eight music specialty counts from the existing work mappings', () => {
    expect(specialtyDefinitions).toHaveLength(8)
    expect(specialtyDefinitions.map((item) => specialtyCount(item.id))).toEqual([35, 24, 32, 13, 3, 51, 18, 0])
    // A topic counts a recording only when a reader can hear a version of
    // it: the prototype's own synthesised clips are study aids, not
    // recordings, so they no longer inflate these numbers.
    expect(specialtyDefinitions.map((item) => specialtyRecordingCount(item.id))).toEqual([25, 11, 5, 1, 0, 3, 0, 0])
    expect(specialtyWorks('childhood')[0]?.id).toBe('CN-C01')
  })
})

describe('MusicView and specialties', () => {
  const expectedThemes = specialtyDefinitions
    .map((theme) => ({
      ...theme,
      songs: publishedSongs.filter((song) => song.specialtyGroups.includes(theme.id)),
    }))
    .filter((theme) => theme.songs.length > 0)

  it('renders only non-empty topics and the 27 playable songs without research blocks', async () => {
    const router = await routerAt('/music')
    const wrapper = mount(MusicView, { global: { plugins: [router] } })

    expect(wrapper.find('h1').text()).toContain('按主题')
    expect(wrapper.findAll('.theme-card')).toHaveLength(expectedThemes.length)
    expect(expectedThemes.length).toBeGreaterThan(0)
    expect(expectedThemes.length).toBeLessThan(specialtyDefinitions.length)
    expect(wrapper.find('.theme-card').attributes('href')).toBe('#theme-childhood')
    expect(wrapper.findAll('.theme-block')).toHaveLength(expectedThemes.length)
    expect(wrapper.findAll('.cl-song-row')).toHaveLength(
      expectedThemes.reduce((total, theme) => total + theme.songs.length, 0),
    )
    expect(wrapper.findAll('.cl-cover-wall__item')).toHaveLength(
      publishedSongs.filter((song) => Boolean(song.cover)).length,
    )
    expect(wrapper.find('.pillar-card').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('待授权')
    expect(wrapper.text()).not.toContain('待采集')
    expect(wrapper.text()).not.toContain('音源线索')
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).not.toContain('/music/sources')
  })

  it('renders only playable childhood songs with direct song and play actions', async () => {
    const router = await routerAt('/music/specialties/childhood')
    const wrapper = mount(SpecialtyView, { global: { plugins: [router] } })
    const childhood = expectedThemes.find((theme) => theme.id === 'childhood')!

    expect(wrapper.find('h1').text()).toBe('童年的歌')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(childhood.songs.length)
    const first = wrapper.find('[data-work="CN-C01"]')
    expect(first.text()).toContain('让我们荡起双桨')
    expect(first.find('.cl-song-card__cover').attributes('href')).toBe('/songs/CN-C01')
    expect(first.find('[data-play="CN-C01"]').exists()).toBe(true)
    expect(wrapper.find('.hero-actions a').text()).toContain(`连续听这个主题 ${childhood.songs.length} 首`)
    expect(wrapper.find('.hero-actions a').attributes('href')).toBe('/works?topic=childhood')
    expect(wrapper.findAll('.lib-peer-list a')).toHaveLength(expectedThemes.length)
    expect(wrapper.text()).not.toContain('候选')
    expect(wrapper.text()).not.toContain('待核验')
    expect(wrapper.text()).not.toContain('研究录音')
  })

  it('gives an empty topic a reader-facing exit and handles an unknown topic', async () => {
    const originalRouter = await routerAt('/music/specialties/original')
    const original = mount(SpecialtyView, { global: { plugins: [originalRouter] } })
    expect(original.findAll('.cl-song-card')).toHaveLength(0)
    expect(original.find('.empty').text()).toContain('这个主题还没有能听的歌')
    expect(original.find('.empty a').attributes('href')).toBe('/music/catalog')
    expect(original.text()).not.toContain('可追溯授权')

    const missingRouter = await routerAt('/music/specialties/not-real')
    const missing = mount(SpecialtyView, { global: { plugins: [missingRouter] } })
    expect(missing.find('h1').text()).toBe('没有找到这个音乐主题')
    expect(missing.find('.works-grid').exists()).toBe(false)
  })
})

describe('story and poetry reader lists', () => {
  it('renders 100 story titles as a reader list and combines keyword and group filters', async () => {
    const router = await routerAt('/story')
    const wrapper = mount(ResearchHallView, {
      props: { hall: 'story' },
      global: { plugins: [router] },
    })

    expect(wrapper.findAll('.tale-row')).toHaveLength(100)
    expect(wrapper.findAll('.group-section')).toHaveLength(9)
    expect(wrapper.find('.result-count').text()).toBe('显示 100 / 100 个')

    // The reader is told the truth about the page in one plain sentence.
    expect(wrapper.text()).toContain('这些故事正在收集原文，还没准备好讲给你听。')

    await wrapper.find('input[type="search"]').setValue('ST-001')
    expect(wrapper.findAll('.tale-row')).toHaveLength(1)
    expect(wrapper.find('.tale-title').text()).toBe('女娲补天')
    expect(wrapper.findAll('.group-section')).toHaveLength(1)

    await wrapper.find('select').setValue('original')
    expect(wrapper.find('.empty').exists()).toBe(true)
    await wrapper.find('.empty button').trigger('click')
    expect(wrapper.findAll('.tale-row')).toHaveLength(100)

    await wrapper.find('select').setValue('original')
    expect(wrapper.findAll('.tale-row')).toHaveLength(15)
    expect(wrapper.text()).toContain('正在征集')
    expect(wrapper.find('.tale-title').text()).toContain('中国节气')
  })

  it('renders 60 poetry titles and keeps research vocabulary off the reader surface', async () => {
    const router = await routerAt('/poetry')
    const wrapper = mount(ResearchHallView, {
      props: { hall: 'poetry' },
      global: { plugins: [router] },
    })

    expect(wrapper.findAll('.tale-row')).toHaveLength(60)
    expect(wrapper.findAll('.group-section')).toHaveLength(10)
    expect(wrapper.find('.result-count').text()).toBe('显示 60 / 60 首')
    expect(wrapper.text()).not.toContain('**')
    expect(wrapper.text()).toContain('这些古诗正在收集原文，还没准备好念给你听。')

    // The research layer's own words must not reach a reader.
    expect(wrapper.text()).not.toContain('待核验')
    expect(wrapper.text()).not.toContain('草稿')
    expect(wrapper.text()).not.toContain('研究记录')
    expect(wrapper.text()).not.toContain('线索数')

    await wrapper.find('select').setValue('music')
    expect(wrapper.findAll('.tale-row')).toHaveLength(6)
    expect(wrapper.find('.group-section h2').text()).toContain('诗词入乐')
  })
})

describe('museum navigation and recording deep links', () => {
  it('opens the mobile navigation and closes it after a route change', async () => {
    const router = await routerAt('/music')
    const wrapper = mount(App, { global: { plugins: [router] } })
    const toggle = wrapper.find('.menu-toggle')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('#mobile-nav').exists()).toBe(true)

    await router.push('/story')
    await flushPromises()
    expect(wrapper.find('#mobile-nav').exists()).toBe(false)
    expect(wrapper.find('.site-footer').exists()).toBe(false)
  })

  it('opens a published song directly through its song-page deep link', async () => {
    const router = await routerAt('/songs/CN-C02')
    const wrapper = mount(SongView, { global: { plugins: [router] } })
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('我们的田野')
    expect(wrapper.findAll('.song-version')).toHaveLength(2)
    expect(wrapper.find('dialog').exists()).toBe(false)
    wrapper.unmount()
  })
})
