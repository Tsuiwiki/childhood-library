import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sampleRecords from '../../design-demos/audio/samples.json'
import { mountAudioWorks, resetSharedPlayer } from './audio-works-harness'

describe('track detail integration', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  })

  afterEach(() => {
    resetSharedPlayer()
    document.body.classList.remove('audio-player-open', 'dialog-open')
    document.body.innerHTML = ''
  })

  it('opens complete metadata, cover, lyrics, score, source and rights for CN-C01', async () => {
    const wrapper = mountAudioWorks(true)
    await wrapper.find('[data-work-detail="CN-C01"]').trigger('click')
    await flushPromises()

    const dialog = wrapper.find('dialog.track-dialog')
    expect(dialog.attributes('open')).not.toBeUndefined()
    expect(dialog.find('#dialog-title').text()).toBe('让我们荡起双桨')
    expect(dialog.find('.dialog-meta').text()).toContain('CN-C01')
    expect(dialog.find('.dialog-meta').text()).toContain('约 2 分 12 秒')
    expect(dialog.find('.dialog-meta').text()).toContain('f362616eb1cca71ab438fbdb739b3dcc2d159f9eef35dce7a8b873fdb48c7f75')
    expect(dialog.find('.song-cover img').attributes('src')).toBe('/song-assets/CN-C01-cover.svg')
    expect(dialog.findAll('.lyrics-lines p')).toHaveLength(18)
    expect(dialog.find('.score-scroll img').attributes('src')).toBe('/song-assets/CN-C01-score.svg')
    expect(dialog.find('.score-downloads a[download]').exists()).toBe(true)
    expect(dialog.find('.sample-links a').attributes('href')).toContain('https://hsjd.jxust.edu.cn/')
    expect(dialog.find('.work-audio-links').text()).toContain('YouTube')
    expect(dialog.find('.work-audio-links').text()).toContain('贺斌演唱')
    expect(dialog.find('.work-audio-links a[href="https://www.youtube.com/watch?v=1ThcRM56bjE"]').exists()).toBe(true)
    expect(dialog.find('#dialog-rights').text()).toContain('不得据此公开发布')
    expect(document.body.classList.contains('dialog-open')).toBe(true)

    await dialog.find('.sample-audio-panel button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.player-title').text()).toBe('让我们荡起双桨')
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C01-original.mp3')

    await dialog.find('.dialog-close').trigger('click')
    await flushPromises()
    expect(wrapper.find('dialog.track-dialog').exists()).toBe(false)
    expect(document.body.classList.contains('dialog-open')).toBe(false)
    expect(wrapper.find('.audio-player').attributes('hidden')).toBeUndefined()
    wrapper.unmount()
  })

  it('switches CN-C02 versions and stops the old version before playing the new one', async () => {
    const wrapper = mountAudioWorks(true)
    await wrapper.find('[data-work-detail="CN-C02"]').trigger('click')
    await flushPromises()

    const select = wrapper.find('#sample-version')
    expect(select.findAll('option')).toHaveLength(2)
    await wrapper.find('.sample-audio-panel button').trigger('click')
    await flushPromises()
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C02-gxzf.flac')

    await select.setValue('1')
    await flushPromises()
    expect(wrapper.find('.sample-audio-panel').text()).toContain('学习强国视频原声版')
    expect(wrapper.find('.audio-player').attributes('hidden')).not.toBeUndefined()

    await wrapper.find('.sample-audio-panel button').trigger('click')
    await flushPromises()
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C02-xuexi-chorus.m4a')
    expect(wrapper.find('.player-file').text()).toContain('公开视频原声音轨 · 童声合唱')
    wrapper.unmount()
  })

  it.each([
    ['EN-T01', 'CC BY-SA 3.0', '须适当署名、提供许可证链接并标明变更；改编后须按相同或兼容许可证共享。许可记录针对此具体录音文件。'],
    ['EN-T02', 'CC0 1.0', '上传者以 CC0 1.0 提供此具体录音；署名非强制，但原型保留作者和来源以便复核。'],
    ['EN-T03', 'CC BY 3.0', '须适当署名、提供许可证链接并标明变更。许可记录针对此具体录音文件。'],
  ])('shows %s as unclassified with neutral styling and its original license text', async (id, license, licenseNote) => {
    const sample = sampleRecords.find((item) => item.id === id)
    expect(sample).toBeDefined()
    if (!sample) throw new Error(`Missing fixture ${id}`)
    expect('sampleType' in sample).toBe(false)
    expect(sample.license).toBe(license)
    expect(sample.licenseNote).toBe(licenseNote)

    const wrapper = mountAudioWorks()
    await wrapper.find('input[type="search"]').setValue(id)
    await wrapper.find(`[data-work-detail="${id}"]`).trigger('click')
    await flushPromises()

    const dialog = wrapper.find('dialog.track-dialog')
    const panel = dialog.find('.sample-audio-panel')
    expect(dialog.find('#sample-audio-title').text()).toBe('未分类录音 · 权利待核验')
    expect(panel.classes()).toContain('is-unclassified')
    expect(panel.classes()).not.toContain('is-open')
    expect(panel.find('button').text()).toBe('试听未分类录音')
    expect(dialog.find('#dialog-rights').text()).toContain('尚未完成类型归类')
    expect(dialog.find('#dialog-rights').text()).toContain('不得视为开放许可素材')
    expect(dialog.find('.dialog-meta').text()).toContain(license)
    expect(panel.find('.sample-audio-meta').text()).toContain(sample.attribution)
    expect(panel.find('.sample-audio-meta').text()).toContain(license)
    expect(dialog.find('.material-sources').text()).toContain(licenseNote)
    expect(dialog.find(`.sample-links a[href="${sample.licenseUrl}"]`).exists()).toBe(true)
    wrapper.unmount()
  })

  it('keeps generated-audio disclosure and closes with Escape/cancel', async () => {
    const wrapper = mountAudioWorks(true)
    await wrapper.find('input[type="search"]').setValue('CN-C22')
    await wrapper.find('[data-work-detail="CN-C22"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('#sample-audio-title').text()).toBe('原创播放示范 · 非原曲')
    expect(wrapper.find('#dialog-rights').text()).toContain('不是本曲旋律或歌曲录音')
    expect(wrapper.find('#dialog-rights').text()).toContain('CC0 许可仅覆盖该新音频')

    await wrapper.find('dialog.track-dialog').trigger('cancel')
    await flushPromises()
    expect(wrapper.find('dialog.track-dialog').exists()).toBe(false)
    expect(document.body.classList.contains('dialog-open')).toBe(false)
    wrapper.unmount()
  })
})
