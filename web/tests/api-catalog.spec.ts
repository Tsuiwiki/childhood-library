import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '@/router'

const work = {id:'w-1',slug:'song',title:'测试儿歌',aliases:[],category:'song',summary:'简介',pillar:'china_classic',language:'zh-CN',region:'中国',historical_context:'背景资料',publication_status:'published',research_status:'reviewed',rights_status:'unknown',quality_status:'suitable',access_method:'source_link',versions:[{id:'r-1',performer:'演唱者甲',ensemble:null,recording_year:1980,release_year:2000,album:'专辑甲',label:'唱片社',version_label:'版本甲',version_kind:'cover',source:{title:'档案来源',publisher:'资料馆',url:'https://example.org/source',verification_status:'checked'},rights:{status:'unknown',license:null},publication_status:'draft',playback_url:null},{id:'r-2',performer:'演唱者乙',ensemble:null,recording_year:1990,release_year:1992,album:'专辑乙',label:null,version_label:'合规版本',version_kind:'cover',source:{title:'发布方',publisher:null,url:'https://example.org/approved',verification_status:'checked'},rights:{status:'verified',license:'CC BY'},publication_status:'published',playback_url:'/api/v1/media/recordings/r-2/play'}]}
function response(data: unknown) { return new Response(JSON.stringify({code:'OK',message:'success',data,request_id:'test'}), {status:200,headers:{'content-type':'application/json'}}) }

describe('catalog API experience', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('searches and filters the API catalog and opens work detail', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response({items:[{id:'w-1',slug:'song',title:'测试儿歌',aliases:[],category:'song',summary:'简介'}],limit:50,offset:0})).mockResolvedValueOnce(response({items:[],limit:50,offset:0})).mockResolvedValueOnce(response({items:[{id:'w-1',slug:'song',title:'测试儿歌',aliases:[],category:'song',summary:'简介'}],limit:50,offset:0})).mockResolvedValueOnce(response(work))
    vi.stubGlobal('fetch',fetchMock)
    const router=createAppRouter(createMemoryHistory()); await router.push('/catalog')
    const wrapper=mount({template:'<RouterView />'}, {global:{plugins:[router]}}); await router.isReady(); await flushPromises()
    expect(wrapper.text()).toContain('测试儿歌')
    const input=wrapper.find('input'); await input.setValue('关键词'); await flushPromises()
    expect(fetchMock.mock.calls[1]?.[0]).toContain('q=%E5%85%B3%E9%94%AE%E8%AF%8D')
    await wrapper.find('select').setValue('song'); await flushPromises()
    expect(fetchMock.mock.calls[2]?.[0]).toContain('category=song')
    await wrapper.find('button').trigger('click'); await flushPromises()
    expect(wrapper.text()).toContain('来源证据')
    wrapper.unmount()
  })
  it('shows version evidence and only renders playback returned by the publication gate', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(work)))
    const router=createAppRouter(createMemoryHistory()); await router.push('/catalog/w-1')
    const wrapper=mount({template:'<RouterView />'}, {global:{plugins:[router]}}); await router.isReady(); await flushPromises()
    expect(wrapper.text()).toContain('research'); expect(wrapper.text()).toContain('rights'); expect(wrapper.text()).toContain('quality'); expect(wrapper.text()).toContain('access'); expect(wrapper.text()).toContain('publication')
    expect(wrapper.text()).toContain('档案来源'); expect(wrapper.text()).toContain('当前没有公开播放入口')
    expect(wrapper.findAll('audio')).toHaveLength(0)
    await wrapper.get('button').trigger('click'); await flushPromises()
    expect(wrapper.find('audio').attributes('src')).toBe('/api/v1/media/recordings/r-2/play')
    wrapper.unmount()
  })
})
