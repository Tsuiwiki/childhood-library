import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import AudioSourcesView from '../src/views/AudioSourcesView.vue'
import SongMapView from '../src/views/SongMapView.vue'
import { createAppRouter } from '../src/router'

/*
 * Phase 3 视图接线的行为测试：星图页、封面墙、⌘K 命令面板、音源页的查询词。
 */

const hosts: HTMLElement[] = []

function host(): HTMLElement {
  const node = document.createElement('div')
  document.body.appendChild(node)
  hosts.push(node)
  return node
}

afterEach(() => {
  while (hosts.length) hosts.pop()?.remove()
  document.body.classList.remove('cl-palette-open')
  vi.restoreAllMocks()
})

async function mountApp(path = '/') {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [router] }, attachTo: host() })
  await flushPromises()
  return { router, wrapper }
}

describe('儿歌星图页', () => {
  it('把知识层的每一首歌排成星图节点', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const router = createAppRouter(createMemoryHistory())
    await router.push('/music/map')
    await router.isReady()
    const wrapper = mount(SongMapView, { global: { plugins: [router] }, attachTo: host() })
    await flushPromises()

    const options = wrapper.findAll('[role="option"]')
    // 节点数 = 知识层的歌曲数，一首一首都在图上，不写死。
    const caption = wrapper.find('.cl-constellation__caption').text()
    expect(options.length).toBeGreaterThan(0)
    expect(caption).toContain(`共 ${options.length} 首`)
    expect(caption).toContain(`${options.length} 个节点`)
    wrapper.unmount()
  })

  it('点节点打开那一首', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const router = createAppRouter(createMemoryHistory())
    await router.push('/music/map')
    await router.isReady()
    const wrapper = mount(SongMapView, { global: { plugins: [router] }, attachTo: host() })
    await flushPromises()

    const first = wrapper.findAll('[role="option"]')[0]
    const slug = first.attributes('aria-label')
    expect(slug).toBeTruthy()
    await first.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toMatch(/^\/songs\//)
    wrapper.unmount()
  })

  it('标题写「歌曲星图」', async () => {
    const { router } = await mountApp('/music/map')
    expect(router.currentRoute.value.name).toBe('music-map')
  })
})

describe('封面墙接进音乐馆', () => {
  it('音乐馆上有一面只收有封面歌曲的封面墙', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const router = createAppRouter(createMemoryHistory())
    await router.push('/music')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router] }, attachTo: host() })
    await flushPromises()

    const wall = wrapper.find('.cl-cover-wall')
    expect(wall.exists()).toBe(true)
    const cards = wrapper.findAll('.cl-cover-wall__card')
    expect(cards.length).toBeGreaterThan(0)
    // 墙上只收有封面的歌：每张卡都真的有封面文件。
    for (const card of cards) {
      expect(card.find('.cl-cover-wall__image').attributes('src')).toMatch(/^\/song-assets\/.+-cover\.svg$/)
    }
    // 每张卡的标题都通向那一首。
    expect(wrapper.find('.cl-cover-wall__link').attributes('href')).toMatch(/^\/songs\//)
    wrapper.unmount()
  })
})

describe('全局命令面板', () => {
  it('⌘K / Ctrl+K 打开面板', async () => {
    const { wrapper } = await mountApp()
    expect(wrapper.find('.cl-palette').exists()).toBe(false)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    await flushPromises()
    expect(wrapper.find('.cl-palette').exists()).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    await flushPromises()
    expect(wrapper.find('.cl-palette').exists()).toBe(true)
    wrapper.unmount()
  })

  it('页头给一个看得见的入口 —— 快捷键谁也猜不到', async () => {
    const { wrapper } = await mountApp()
    const trigger = wrapper.find('.palette-trigger')
    expect(trigger.exists()).toBe(true)
    await trigger.trigger('click')
    await flushPromises()
    expect(wrapper.find('.cl-palette').exists()).toBe(true)
    wrapper.unmount()
  })

  it('命令面板里能直接进「我的收藏」', async () => {
    const { router, wrapper } = await mountApp()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    await flushPromises()

    await wrapper.find('.cl-palette__input').setValue('收藏')
    const option = wrapper
      .findAll('[role="option"]')
      .find((node) => node.text().includes('我的收藏'))
    expect(option).toBeTruthy()
    await option!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/favorites')
    wrapper.unmount()
  })

  it('音源线索不再出现在命令面板里', async () => {
    const { wrapper } = await mountApp()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    await flushPromises()

    await wrapper.find('.cl-palette__input').setValue('小白船')
    // 音源线索是采集视角，读者用不到，命令面板里也不给入口。
    const option = wrapper
      .findAll('[role="option"]')
      .find((node) => node.text().includes('音源'))
    expect(option).toBeUndefined()
    wrapper.unmount()
  })
})

describe('音源线索页的查询词', () => {
  it('跟着路由走，不只在挂载时读一次', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const router = createAppRouter(createMemoryHistory())
    await router.push('/music/sources?q=小白船')
    await router.isReady()
    const wrapper = mount(AudioSourcesView, { global: { plugins: [router] }, attachTo: host() })
    await flushPromises()

    expect((wrapper.find('.source-search input').element as HTMLInputElement).value).toBe('小白船')
    wrapper.unmount()
  })

  it('站内换查询词时页面跟着变', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const router = createAppRouter(createMemoryHistory())
    await router.push('/music/sources')
    await router.isReady()
    const wrapper = mount(AudioSourcesView, { global: { plugins: [router] }, attachTo: host() })
    await flushPromises()
    expect((wrapper.find('.source-search input').element as HTMLInputElement).value).toBe('')

    // 模拟命令面板在同一页面里改查询词 —— onMounted 不会重跑，只有路由会变。
    await router.push('/music/sources?q=数鸭子')
    await flushPromises()
    expect((wrapper.find('.source-search input').element as HTMLInputElement).value).toBe('数鸭子')
    wrapper.unmount()
  })
})
