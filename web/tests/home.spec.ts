import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import HomeView from '../src/views/HomeView.vue'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'
import { publishedSongs } from '../src/research/readerSongs'
import { specialtyDefinitions } from '../src/research/specialties'
import { createAppRouter } from '../src/router'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

afterEach(async () => {
  useAudioPlayer().closePlayer()
  await flushPromises()
  vi.restoreAllMocks()
  document.body.classList.remove('audio-player-open', 'dialog-open')
  document.body.innerHTML = ''
})

describe('published-song home page', () => {
  it('shows eight playable favourites with song deep links and no backstage placeholders', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    await router.isReady()
    const wrapper = mount(HomeView, { global: { plugins: [router] } })

    expect(wrapper.find('h1').text()).toContain('一首一首收进来')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(8)
    expect(wrapper.find('[data-work="CN-C01"] .cl-song-card__cover').attributes('href')).toBe('/songs/CN-C01')
    expect(wrapper.find('[data-work="CN-C01"] img').attributes('src')).toBe('/covers-redrawn/CN-C01.jpg')
    expect(wrapper.find('[data-work="CN-C01"] .cl-song-card__no').text()).toBe('CN-001')
    expect(wrapper.find('[data-work="CN-C01"]').text()).toContain('让我们荡起双桨')
    expect(wrapper.find('[data-work="CN-C01"] .cl-song-card__lyric').text()).toContain('让我们荡起双桨，')
    expect(wrapper.find('[data-work="CN-C01"] .cl-song-card__meta').text()).toContain('中央人民')
    expect(wrapper.find('[data-work="CN-C01"] .cl-song-card__sub').text()).toContain('1955 年')
    expect(wrapper.findAll('.summary-strip a')).toHaveLength(3)
    expect(wrapper.find('.summary-strip').text()).toContain(String(publishedSongs.length))
    expect(wrapper.findAll('.summary-strip a')[2].attributes('href')).toBe('/story')
    expect(wrapper.find('.boundary').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('关于这些录音')
    expect(wrapper.text()).not.toContain('音源线索')
    expect(wrapper.text()).not.toContain('待采集')
    expect(wrapper.text()).not.toContain('待核验')
  })

  it('offers non-empty collections, reading halls, favourites and the full catalogue', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    await router.isReady()
    const wrapper = mount(HomeView, { global: { plugins: [router] } })
    const expectedCollections = specialtyDefinitions.filter((theme) =>
      publishedSongs.some((song) => song.specialtyGroups.includes(theme.id)),
    )

    expect(wrapper.findAll('.collection-card')).toHaveLength(expectedCollections.length)
    expect(expectedCollections.length).toBeGreaterThan(0)
    expect(wrapper.findAll('.reading-card')).toHaveLength(3)
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs).toContain('/music/catalog')
    expect(hrefs).toContain('/favorites')
    for (const theme of expectedCollections) {
      expect(hrefs).toContain(`/music/specialties/${theme.id}`)
    }
    expect(hrefs.some((href) => href?.startsWith('/works?topic='))).toBe(false)
    expect(hrefs).not.toContain('/library')
    expect(hrefs).toContain('/story')
    expect(hrefs).toContain('/poetry')
    expect(hrefs).not.toContain('/music/sources')
  })

  it('plays a real recording, offers resume and keeps it across routes', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } })

    await wrapper.find('[data-play="CN-C01"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C01-original.mp3')
    expect(wrapper.find('[data-play="CN-C01"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-recent-resume]').exists()).toBe(true)

    await router.push('/music')
    await flushPromises()
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C01-original.mp3')
    wrapper.unmount()
  })
})
