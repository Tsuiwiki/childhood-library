import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'
import { useAudioPlayer } from '@/composables/useAudioPlayer'

const summary = { id: 'w-1', slug: 'song', title: '测试儿歌', aliases: ['小测试'], category: 'song', summary: '简介' }
const work = {
  ...summary,
  pillar: 'chinese_classic', language: 'zh-CN', region: '中国', historical_context: '背景资料',
  publication_status: 'published', research_status: 'reviewed', rights_status: 'unknown',
  quality_status: 'suitable', access_method: 'source_link',
  versions: [
    { id: 'r-1', performer: '演唱者甲', ensemble: null, recording_year: 1980, release_year: 2000, album: '专辑甲', label: '唱片社', version_label: '版本甲', version_kind: 'cover', source: { title: '档案来源', publisher: '资料馆', url: 'https://example.org/source', verification_status: 'checked' }, rights: { status: 'unknown', license: null }, publication_status: 'draft', playback_url: null },
    { id: 'r-2', performer: '演唱者乙', ensemble: null, recording_year: 1990, release_year: 1992, album: '专辑乙', label: null, version_label: '合规版本', version_kind: 'modern_cover', source: { title: '发布方', publisher: null, url: 'https://example.org/approved', verification_status: 'checked' }, rights: { status: 'verified', license: 'CC BY' }, publication_status: 'published', playback_url: '/api/v1/media/recordings/r-2/play' },
  ],
}
function response(data: unknown) {
  return new Response(JSON.stringify({ code: 'OK', message: 'success', data, request_id: 'test' }), { status: 200, headers: { 'content-type': 'application/json' } })
}

async function mountRoute(path: string): Promise<VueWrapper> {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  const wrapper = mount({ template: '<RouterView />' }, { global: { plugins: [router] } })
  await router.isReady()
  await flushPromises()
  return wrapper
}

describe('catalog API experience', () => {
  beforeEach(() => useAudioPlayer().closePlayer())
  afterEach(() => vi.unstubAllGlobals())

  it('lists published works with Chinese labels and no raw enum tokens', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ items: [summary], limit: 100, offset: 0 }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountRoute('/catalog')

    expect(wrapper.find('h1').text()).toBe('已发布作品')
    expect(wrapper.text()).toContain('测试儿歌')
    expect(wrapper.text()).toContain('歌曲')
    expect(wrapper.text()).toContain('找到 1 部已发布作品')
    expect(wrapper.text()).not.toContain('song')
    expect(wrapper.findAll('.catalog-card')).toHaveLength(1)
    wrapper.unmount()
  })

  it('searches and filters the catalogue through the API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ items: [summary], limit: 100, offset: 0 }))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountRoute('/catalog')

    await wrapper.find('input[type="search"]').setValue('关键词')
    await flushPromises()
    expect(fetchMock.mock.calls[1]?.[0]).toContain('q=%E5%85%B3%E9%94%AE%E8%AF%8D')

    const chip = wrapper.findAll('.cl-filter__chip').find((button) => button.text() === '歌曲')
    await chip?.trigger('click')
    await flushPromises()
    expect(fetchMock.mock.calls[2]?.[0]).toContain('category=song')
    wrapper.unmount()
  })

  it('states honestly that no work has passed the publication gate', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ items: [], limit: 100, offset: 0 })))
    const wrapper = await mountRoute('/catalog')

    expect(wrapper.find('.catalog-empty').exists()).toBe(true)
    expect(wrapper.text()).toContain('还没有作品通过发布门禁')
    expect(wrapper.text()).toContain('百年儿歌目录')
    expect(wrapper.text()).toContain('已有录音')
    wrapper.unmount()
  })

  it('shows the five independent dimensions and the version evidence', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(work)))
    const wrapper = await mountRoute('/catalog/w-1')

    expect(wrapper.find('h1').text()).toBe('测试儿歌')
    expect(wrapper.text()).toContain('研究状态')
    expect(wrapper.text()).toContain('权利状态')
    expect(wrapper.text()).toContain('质量状态')
    expect(wrapper.text()).toContain('访问方式')
    expect(wrapper.text()).toContain('发布状态')
    expect(wrapper.text()).toContain('已复核')
    expect(wrapper.text()).toContain('权利未知')
    expect(wrapper.text()).toContain('适合儿童')
    expect(wrapper.text()).toContain('来源链接')
    expect(wrapper.text()).toContain('档案来源')
    expect(wrapper.text()).toContain('当前没有公开播放入口')
    // The raw backend enum tokens must never reach the reader.
    expect(wrapper.text()).not.toContain('research_status')
    expect(wrapper.text()).not.toContain('reviewed')
    expect(wrapper.text()).not.toContain('source_link')
    expect(wrapper.text()).not.toContain('chinese_classic')
    wrapper.unmount()
  })

  it('hands only gate-approved playback to the shared player', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(work)))
    const wrapper = await mountRoute('/catalog/w-1')

    const player = useAudioPlayer()
    expect(player.selectedTrack.value).toBeNull()

    const play = wrapper.findAll('button').find((button) => button.attributes('data-play') === 'r-2')
    await play?.trigger('click')
    await flushPromises()

    expect(player.selectedTrack.value?.source).toBe('/api/v1/media/recordings/r-2/play')
    expect(player.selectedTrack.value?.kind).toBe('catalog')
    wrapper.unmount()
  })
})
