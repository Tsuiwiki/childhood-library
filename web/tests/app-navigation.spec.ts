import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { createAppRouter } from '../src/router'

async function mountApp(path = '/') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

describe('header navigation plan', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  it('groups the header by what a visitor can do, not by page role', async () => {
    const { wrapper } = await mountApp()
    const groups = wrapper.findAll('.desktop-nav .nav-group')

    // Three groups plus the archive link that leaves the Vue app.
    expect(groups).toHaveLength(4)
    expect(groups[0].find('.nav-group__title').text()).toBe('歌')
    expect(groups[1].find('.nav-group__title').text()).toBe('读')
    expect(groups[2].find('.nav-group__title').text()).toBe('逛')
    expect(groups[3].find('a').attributes('href')).toBe('/research.html')
    wrapper.unmount()
  })

  it('names every destination as a kind of content', async () => {
    const { wrapper } = await mountApp()
    const groups = wrapper.findAll('.desktop-nav .nav-group')

    expect(groups[0].findAll('a').map((link) => link.text())).toEqual([
      '歌曲目录',
      '我的收藏',
    ])
    expect(groups[1].findAll('a').map((link) => link.text())).toEqual(['故事', '诗词'])
    expect(groups[2].findAll('a').map((link) => link.text())).toEqual(['主题', '歌曲星图'])
    wrapper.unmount()
  })

  it('keeps every live page reachable from the header', async () => {
    const { wrapper } = await mountApp()
    const hrefs = wrapper.findAll('.desktop-nav a').map((link) => link.attributes('href'))
    for (const href of [
      '/music/catalog',
      '/favorites',
      '/story',
      '/poetry',
      '/music',
      '/music/map',
    ]) {
      expect(hrefs).toContain(href)
    }
    wrapper.unmount()
  })

  it('keeps the collection backstage out of the header', async () => {
    const { wrapper } = await mountApp()
    const hrefs = wrapper.findAll('.desktop-nav a').map((link) => link.attributes('href'))

    // 音源线索、采集状态、资料总览都是采集视角，不进前台导航。
    expect(hrefs).not.toContain('/music/sources')
    expect(hrefs).not.toContain('/library')
    expect(hrefs).not.toContain('/works')
    // The published-works page has no works behind the gate yet; it stays a
    // route for the internal checks but must not occupy a navigation slot.
    expect(hrefs).not.toContain('/catalog')
    // 书房首页 is the brand mark; repeating it in the nav only adds noise.
    expect(wrapper.find('.desktop-nav a[href="/"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('presents the mobile menu as labelled groups with a home entry', async () => {
    const { wrapper } = await mountApp()
    await wrapper.find('.menu-toggle').trigger('click')
    await flushPromises()

    const menu = wrapper.find('#mobile-nav')
    expect(menu.exists()).toBe(true)
    expect(menu.find('.mobile-nav__home').attributes('href')).toBe('/')

    expect(menu.findAll('.nav-group__title').map((title) => title.text())).toEqual([
      '歌',
      '读',
      '逛',
    ])
    const grids = menu.findAll('.nav-group__items')
    expect(grids).toHaveLength(3)
    expect(grids[0].findAll('a')).toHaveLength(2)
    expect(grids[1].findAll('a')).toHaveLength(2)
    expect(grids[2].findAll('a')).toHaveLength(2)
    expect(menu.find('.nav-group--archive a').attributes('href')).toBe('/research.html')
    wrapper.unmount()
  })
})
