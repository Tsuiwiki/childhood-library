import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LibraryIndexView from '../src/views/LibraryIndexView.vue'
import ResearchHallView from '../src/views/ResearchHallView.vue'
import WorksView from '../src/views/WorksView.vue'
import { documentUrl, documentsForWork } from '../src/research/documents'
import { specialtyCatalog, workSpecialties } from '../src/research/specialties'
import { createAppRouter } from '../src/router'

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
})

async function routerAt(path: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  return router
}

describe('connected library research', () => {
  it('keeps work identities searchable and leaves research documents off the reader page', async () => {
    expect(specialtyCatalog).toHaveLength(105)
    expect(workSpecialties('CN-C03').map((item) => item.id)).toEqual(['childhood', 'nature'])
    const documents = documentsForWork('CN-C03')
    expect(documents.map((item) => item.id)).toEqual(['songs-history-02', 'songs-research-02', 'songs-audio-links-07', 'songs-audio-catalog-10', 'songs-research-17', 'songs-research-19', 'songs-research-20', 'songs-research-21', 'songs-research-22'])
    expect(documentUrl(documents[0]!.path)).toContain('github.com/Tsuiwiki/childhood-library/blob/main/docs/')

    const router = await routerAt('/library')
    const wrapper = mount(LibraryIndexView, { global: { plugins: [router] } })
    expect(wrapper.findAll('.hall-card')).toHaveLength(3)
    // The research document cards and the governance block are gone from the
    // reader surface; the internal archive stays behind /research.html.
    expect(wrapper.findAll('.document-card')).toHaveLength(0)
    expect(wrapper.find('.governance').exists()).toBe(false)
    expect(wrapper.find('.result-list').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('批次')

    await wrapper.find('#library-query').setValue('小燕子')
    expect(wrapper.findAll('.result-card')).toHaveLength(1)
    expect(wrapper.find('.result-card a').attributes('href')).toBe('/works?work=CN-C03')
  })

  it('combines cross-hall search, reader filters and empty-state recovery', async () => {
    const router = await routerAt('/library')
    const wrapper = mount(LibraryIndexView, { global: { plugins: [router] } })

    await wrapper.find('#library-query').setValue('女娲补天')
    expect(wrapper.find('.result-card h4').text()).toBe('女娲补天')
    expect(decodeURIComponent(wrapper.find('.result-card a').attributes('href') ?? '')).toBe('/story?q=女娲补天')

    // The old-song catalogue is filed under 儿歌, not under a research name.
    await wrapper.find('#library-query').setValue('两只老虎')
    expect(wrapper.findAll('.result-card.is-catalog')).toHaveLength(1)
    expect(wrapper.find('.result-card.is-catalog').text()).toContain('第一卷')

    // Research batch names are no longer part of the reader's vocabulary.
    await wrapper.find('#library-query').setValue('批次 04')
    expect(wrapper.findAll('.result-card')).toHaveLength(0)
    expect(wrapper.find('.empty').exists()).toBe(true)

    const storyFilter = wrapper.findAll('.filters button').find((button) => button.text() === '故事')!
    await storyFilter.trigger('click')
    expect(wrapper.find('.empty').exists()).toBe(true)
    await wrapper.find('.empty button').trigger('click')
    expect(wrapper.find('.result-list').exists()).toBe(false)
    expect(wrapper.find('#library-query').element).toHaveProperty('value', '')
  })

  it('opens the story list filtered by the title picked from the library search', async () => {
    const router = await routerAt('/story?q=女娲补天')
    const wrapper = mount(ResearchHallView, { props: { hall: 'story' }, global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.find('input[type="search"]').element).toHaveProperty('value', '女娲补天')
    expect(wrapper.findAll('.tale-row')).toHaveLength(2)
    expect(wrapper.find('.tale-title').text()).toBe('女娲补天')
  })

  it('links a playable song to its reader detail without exposing research records', async () => {
    const router = await routerAt('/works')
    const wrapper = mount(WorksView, { attachTo: document.body, global: { plugins: [router] } })
    await wrapper.find('input[type="search"]').setValue('小燕子')

    expect(wrapper.find('a[href="/songs/CN-C03"]').exists()).toBe(true)
    expect(wrapper.find('[data-work-detail="CN-C03"]').exists()).toBe(false)
    expect(wrapper.find('.work-context').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('逐曲研究档案')
    expect(wrapper.text()).not.toContain('批次 02')
    wrapper.unmount()
    document.body.innerHTML = ''
  })
})
