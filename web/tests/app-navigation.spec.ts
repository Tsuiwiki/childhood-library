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

  it('groups the desktop destinations instead of listing every page flat', async () => {
    const { wrapper } = await mountApp()
    const groups = wrapper.findAll('.desktop-nav .nav-group')

    expect(groups).toHaveLength(3)
    expect(groups[0].findAll('a').map((link) => link.text())).toEqual([
      '儿童音乐馆',
      '儿童故事馆',
      '古诗词馆',
    ])
    expect(groups[1].findAll('a').map((link) => link.text())).toEqual([
      '资料总览',
      '百年儿歌目录',
      '已发布作品',
      '已有录音',
      '儿歌音源链接',
    ])
    expect(groups[2].find('a').attributes('href')).toBe('/research.html')
    // 书房首页 is the brand mark; repeating it in the nav only adds noise.
    expect(wrapper.find('.desktop-nav a[href="/"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps every live page reachable from the header', async () => {
    const { wrapper } = await mountApp()
    const hrefs = wrapper.findAll('.desktop-nav a').map((link) => link.attributes('href'))
    for (const href of [
      '/music',
      '/story',
      '/poetry',
      '/library',
      '/music/catalog',
      '/catalog',
      '/works',
      '/music/sources',
    ]) {
      expect(hrefs).toContain(href)
    }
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
      '三座馆',
      '查资料',
    ])
    const grids = menu.findAll('.nav-group__items')
    expect(grids).toHaveLength(2)
    expect(grids[0].findAll('a')).toHaveLength(3)
    expect(grids[1].findAll('a')).toHaveLength(5)
    expect(menu.find('.nav-group--archive a').attributes('href')).toBe('/research.html')
    wrapper.unmount()
  })

  it('exposes the audio source page that used to be unreachable from the header', async () => {
    const { wrapper } = await mountApp()
    expect(wrapper.find('.desktop-nav a[href="/music/sources"]').text()).toBe('儿歌音源链接')
    wrapper.unmount()
  })
})
