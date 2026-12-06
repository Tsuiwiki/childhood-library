import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CatalogView from '../src/views/CatalogView.vue'
import FavoritesView from '../src/views/FavoritesView.vue'
import { publishedCategories, publishedSongs } from '@/research/readerSongs'
import { readerSongs } from '@/research/readerSongs'
import { createAppRouter } from '@/router'

const STORAGE_KEY = 'childhood-library:favorites:v1'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  window.localStorage.removeItem(STORAGE_KEY)
})

async function mountView(component: unknown, path = '/music/catalog') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return mount(component as never, { global: { plugins: [router] } })
}

const mountCatalog = (path = '/music/catalog') => mountView(CatalogView, path)

/**
 * 音乐馆目录只放**能播的歌**。
 *
 * 这是音乐馆的头一条规矩：音乐馆不是采集目录。只有名字的、只有书目
 * 条目的、只有第三方播放链接的，都不出现在这一页。
 */
describe('歌曲目录', () => {
  it('shows only songs that can actually be played', () => {
    // 319 首歌里，绝大多数还没有录音。目录页只放能播的那一小部分。
    expect(readerSongs.length).toBe(319)
    expect(publishedSongs.length).toBeGreaterThan(0)
    expect(publishedSongs.length).toBeLessThan(readerSongs.length)
    for (const song of publishedSongs) {
      expect(song.audible).toBe(true)
      expect(song.cover).toBeTruthy()
      expect(song.artist).toBeTruthy()
      expect(song.duration).toBeTruthy()
    }
  })

  it('groups songs into categories that actually have content', () => {
    const total = publishedCategories.find((item) => item.id === 'all')!.songs.length
    expect(total).toBe(publishedSongs.length)
    for (const item of publishedCategories) {
      expect(item.songs.length).toBeGreaterThan(0)
    }
    const sum = publishedCategories
      .filter((item) => item.id !== 'all')
      .reduce((acc, item) => acc + item.songs.length, 0)
    expect(sum).toBe(total)

    // 只按资料中明确写出的类型归类，不凭歌名猜测。
    const traditional = publishedCategories.find((item) => item.id === 'traditional')!
    const campus = publishedCategories.find((item) => item.id === 'campus')!
    expect(traditional.songs.map((song) => song.title)).toContain('Twinkle, Twinkle, Little Star')
    expect(campus.songs.map((song) => song.title)).toEqual(expect.arrayContaining(['让我们荡起双桨', '童年']))
  })

  it('renders one card per playable song, with cover, artist, duration and a play button', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('歌曲目录')
    const cards = wrapper.findAll('.cl-song-card')
    expect(cards.length).toBeGreaterThan(0)
    // 一屏放下全部，不需要分页
    expect(cards.length).toBe(publishedSongs.length)

    const first = cards[0]!
    expect(first.find('.cl-song-card__cover img').exists()).toBe(true)
    expect(first.find('.cl-song-card__title').text()).toBeTruthy()
    expect(first.find('.cl-song-card__play').exists()).toBe(true)
    expect(first.find('.cl-song-card__favorite').exists()).toBe(true)
    expect(first.find('.cl-song-card__duration').exists()).toBe(true)
  })

  it('follows the redrawn card layout, with a catalogue number and inset illustrations for every song', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const cards = wrapper.findAll('.cl-song-card')
    for (const card of cards) {
      expect(card.find('.cl-song-card__kicker').text()).toBe(card.find('.cl-song-card__title').text())
    }
    expect(cards.filter((card) => card.find('.cl-song-card__no').exists()).length).toBe(publishedSongs.length)
    expect(wrapper.findAll('img[src^="/covers-redrawn/"], img[src^="/song-assets/"]')).toHaveLength(publishedSongs.length)
  })

  it('never offers a song that has no recording', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const text = wrapper.text()
    // 不能播的歌不在这一页，所以「暂无录音」这种话也不会出现
    expect(text).not.toContain('暂无录音')
    expect(text).not.toContain('还在找录音')
    expect(wrapper.findAll('.cl-song-row')).toHaveLength(0)
  })

  it('does not show collection-work vocabulary to readers', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const text = wrapper.text()
    for (const word of ['待采集', '采集进度', '研究录音', '音源线索', '种子库', '已登记', '待授权', '待核验']) {
      expect(text).not.toContain(word)
    }
  })

  it('searches by title, performer and credits', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()
    const search = wrapper.find('input[type="search"]')

    await search.setValue('丢手绢')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(1)

    // 演唱者也能搜
    await search.setValue('王丹凤')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(1)
    expect(wrapper.find('.cl-song-card__title').text()).toContain('小燕子')

    // 词曲作者也能搜
    await search.setValue('乔羽')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(1)
    expect(wrapper.find('.cl-song-card__title').text()).toContain('让我们荡起双桨')

    await search.setValue('不存在的歌')
    expect(wrapper.find('.catalog-empty').exists()).toBe(true)
    await wrapper.find('.catalog-empty button').trigger('click')
    expect(wrapper.findAll('.cl-song-card').length).toBe(publishedSongs.length)
  })

  it('filters by category', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const world = publishedCategories.find((item) => item.id === 'world')!
    const buttons = wrapper.findAll('.catalog-kinds button')
    const worldButton = buttons.find((button) => button.text().startsWith('世界经典'))!
    await worldButton.trigger('click')
    expect(wrapper.findAll('.cl-song-card')).toHaveLength(world.songs.length)
  })

  it('adds a song to favourites and keeps it after a reload', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const first = wrapper.findAll('.cl-song-card')[0]!
    const slug = first.attributes('data-work')!
    await first.find('.cl-song-card__favorite').trigger('click')
    await flushPromises()

    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    expect(stored).toContain(slug)

    // 再点一次取消收藏
    await first.find('.cl-song-card__favorite').trigger('click')
    await flushPromises()
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')).not.toContain(slug)
  })
})

describe('我的收藏', () => {
  it('shows an honest empty state when nothing is saved', async () => {
    window.history.replaceState({}, '', '/favorites')
    const wrapper = await mountView(FavoritesView, '/favorites')
    await flushPromises()
    expect(wrapper.find('.favorites-empty').exists()).toBe(true)
    expect(wrapper.find('a[href="/music/catalog"]').exists()).toBe(true)
  })

  it('lists saved songs and removes one when it is un-starred', async () => {
    const slug = publishedSongs[0]!.slug
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([slug]))
    window.history.replaceState({}, '', '/favorites')
    const wrapper = await mountView(FavoritesView, '/favorites')
    await flushPromises()

    expect(wrapper.findAll('.cl-song-card')).toHaveLength(1)
    await wrapper.find('.cl-song-card__favorite').trigger('click')
    await flushPromises()
    expect(wrapper.find('.favorites-empty').exists()).toBe(true)
  })
})
