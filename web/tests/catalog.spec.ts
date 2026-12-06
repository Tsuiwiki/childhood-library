import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CatalogView from '../src/views/CatalogView.vue'
import {
  catalogAudioLinks,
  catalogAvailability,
  catalogDocumentUrl,
  catalogEntries,
  catalogLineUrl,
  catalogRecordings,
  catalogStats,
} from '@/research/catalog'
import { readerSongs, readerTitle } from '@/research/readerSongs'
import { createAppRouter } from '@/router'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

async function mountCatalog(path = '/music/catalog') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return mount(CatalogView, { global: { plugins: [router] } })
}

/**
 * 目录页现在是行式列表（借鉴词光图鉴页），数据源是 319 首全集。
 * 这些断言守的是**实质**：公开目录一条不少、整页不出现采集词汇、
 * 能听的给真播放器、不能听的诚实说没有、分页还正常。
 */
describe('儿歌目录', () => {
  it('keeps all 219 published rows with verifiable source line numbers', () => {
    expect(catalogEntries).toHaveLength(219)
    expect(catalogStats.v1).toBe(139)
    expect(catalogStats.v4).toBe(80)
    expect(new Set(catalogEntries.map((entry) => entry.id)).size).toBe(219)
    expect(catalogEntries[0]).toMatchObject({ id: 'V1-001', title: '小老鼠上灯台', volume: 'V1', sourceLine: 47 })
    expect(catalogEntries[218]).toMatchObject({ id: 'V4-080', title: '奔跑吧蜗牛', sourceLine: 272 })
    expect(catalogLineUrl(catalogEntries[0]!)).toBe(`${catalogDocumentUrl}#L47`)
  })

  it('derives availability from real recordings and source links, never inventing audio', () => {
    const paddle = catalogEntries.find((entry) => entry.title === '丢手绢')!
    expect(catalogAvailability(paddle)).toBe('recording')
    expect(catalogRecordings(paddle).length).toBeGreaterThan(0)
    const rabbit = catalogEntries.find((entry) => entry.title === '小兔子乖乖')!
    expect(catalogAvailability(rabbit)).toBe('source')
    expect(catalogAudioLinks(rabbit).length).toBeGreaterThan(0)
  })

  it('lists every song the library knows, not only the published catalogue', () => {
    // 319 = 公开目录去重后的 218 首 + 策展档案独有的 101 首。
    expect(readerSongs).toHaveLength(319)
    // 公开目录那部分一首不少，只是读者看到的名字去掉了策展用的限定词。
    const readerTitles = new Set(readerSongs.map((song) => song.title))
    for (const entry of catalogEntries) {
      expect(readerTitles.has(readerTitle(entry.title))).toBe(true)
    }
  })

  it('lists works as rows and never shows a fake player', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    expect(wrapper.find('h1').text()).toBe('儿歌目录')
    expect(wrapper.text()).toContain('319')
    expect(wrapper.find('audio').exists()).toBe(false)
    expect(wrapper.findAll('.cl-song-row').length).toBeGreaterThan(0)
    expect(wrapper.find('.catalog-count').text()).toContain('第 1 /')
  })

  it('does not show collection-work vocabulary to readers', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()

    const text = wrapper.text()
    // 这些是我们的采集状态，不该出现在读者眼前
    expect(text).not.toContain('仅目录登记')
    expect(text).not.toContain('待采集')
    expect(text).not.toContain('采集进度')
    expect(text).not.toContain('研究录音')
    expect(text).not.toContain('音源线索')
    expect(text).not.toContain('种子库')
    expect(text).not.toContain('已登记')
    // 但「还在找录音」这类诚实告知要留着
    expect(text).toContain('还在找录音')
  })

  it('gives a real player only where a real recording exists', async () => {
    window.history.replaceState({}, '', '/music/catalog?q=丢手绢')
    const wrapper = await mountCatalog('/music/catalog?q=丢手绢')
    await flushPromises()
    const row = wrapper.find('.cl-song-row')
    expect(row.text()).toContain('丢手绢')
    expect(row.find('.cl-song-row__play').exists()).toBe(true)
  })

  it('offers the original site as a way out when the recording is elsewhere', async () => {
    window.history.replaceState({}, '', '/music/catalog?q=小兔子乖乖')
    const rabbit = await mountCatalog('/music/catalog?q=小兔子乖乖')
    await flushPromises()
    expect(rabbit.find('a[href*="/music/sources?q="]').exists()).toBe(true)
  })

  it('marks works without a recording as silent instead of offering a player', async () => {
    window.history.replaceState({}, '', '/music/catalog?q=小老鼠上灯台')
    const wrapper = await mountCatalog('/music/catalog?q=小老鼠上灯台')
    await flushPromises()
    const row = wrapper.find('.cl-song-row')
    expect(row.exists()).toBe(true)
    expect(row.find('.cl-song-row__play').exists()).toBe(false)
    expect(row.text()).toContain('暂无录音')
  })

  it('shows one line of words when the words are recorded', async () => {
    window.history.replaceState({}, '', '/music/catalog?q=让我们荡起双桨')
    const wrapper = await mountCatalog('/music/catalog?q=让我们荡起双桨')
    await flushPromises()
    const row = wrapper.find('.cl-song-row')
    expect(row.find('.cl-song-row__lyric').exists()).toBe(true)
    expect(row.find('.cl-song-row__lyric').text()).toContain('让我们荡起双桨')
    // 词和谱都有，所以两个标记都在
    expect(row.findAll('.cl-song-row__mark')).toHaveLength(2)
  })

  it('combines search, audibility filter, content filter, pagination and empty-state recovery', async () => {
    window.history.replaceState({}, '', '/music/catalog')
    const wrapper = await mountCatalog()
    await flushPromises()
    const search = wrapper.find('input[type="search"]')

    const audible = readerSongs.filter((song) => song.audible).length
    const withWords = readerSongs.filter((song) => song.hasWords).length

    await wrapper.findAll('.catalog-kinds')[0]!.findAll('button')[1]!.trigger('click')
    expect(wrapper.find('.catalog-count').text()).toContain(`找到 ${audible} 首`)

    await wrapper.findAll('.catalog-kinds')[0]!.findAll('button')[2]!.trigger('click')
    expect(wrapper.find('.catalog-count').text()).toContain(`找到 ${readerSongs.length - audible} 首`)

    await wrapper.findAll('.catalog-kinds')[0]!.findAll('button')[0]!.trigger('click')
    await wrapper.findAll('.catalog-states button')[1]!.trigger('click')
    expect(wrapper.find('.catalog-count').text()).toContain('找到 14 首')

    await wrapper.findAll('.catalog-states button')[0]!.trigger('click')
    await search.setValue('送别')
    expect(wrapper.findAll('.cl-song-row')).toHaveLength(1)
    expect(wrapper.find('.cl-song-row__title').text()).toBe('送别')

    await search.setValue('不存在的歌')
    expect(wrapper.find('.catalog-empty').exists()).toBe(true)
    await wrapper.find('.catalog-empty button').trigger('click')
    expect(wrapper.findAll('.cl-song-row').length).toBeGreaterThan(0)
    await wrapper.find('[aria-label="第 2 页"]').trigger('click')
    expect(wrapper.find('.catalog-count').text()).toContain('第 2 /')
    expect(withWords).toBe(14)
  })
})
