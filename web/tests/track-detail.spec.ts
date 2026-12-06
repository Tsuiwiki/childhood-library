import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'
import { createAppRouter } from '../src/router'

async function mountSong(slug: string) {
  const router = createAppRouter(createMemoryHistory())
  await router.push(`/songs/${slug}`)
  await router.isReady()
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('song detail playback integration', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  })

  afterEach(() => {
    useAudioPlayer().closePlayer()
    vi.restoreAllMocks()
    document.body.classList.remove('audio-player-open', 'dialog-open')
    document.body.innerHTML = ''
  })

  it('opens reader-facing song metadata and plays the primary recording', async () => {
    const wrapper = await mountSong('CN-C01')

    expect(wrapper.find('.song-head h1').text()).toBe('让我们荡起双桨')
    expect(wrapper.find('.song-cover img').attributes('src')).toBe('/song-assets/CN-C01-cover.svg')
    expect(wrapper.findAll('.song-lyrics__lines p')).toHaveLength(18)
    expect(wrapper.find('.song-score__scroll img').attributes('src')).toBe('/song-assets/CN-C01-score.svg')
    expect(wrapper.find('.song-sources').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('中国儿童歌曲百年经典')
    expect(wrapper.text()).not.toContain('录音来源')
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('采集日期')
    expect(wrapper.text()).not.toContain('SHA-256')
    expect(wrapper.text()).not.toContain('权利待核验')

    await wrapper.find('.song-version .play-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.player-title').text()).toBe('让我们荡起双桨')
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C01-original.mp3')
    expect(wrapper.find('.player-kicker').text()).toContain('中央人民广播电台少年广播合唱团')
    wrapper.unmount()
  })

  it('switches between two sung versions on the song page', async () => {
    const wrapper = await mountSong('CN-C02')
    const versions = wrapper.findAll('.song-version')
    expect(versions).toHaveLength(2)
    expect(versions[1].text()).toContain('学习强国视频原声版')

    await versions[0].find('.play-button').trigger('click')
    await flushPromises()
    const audio = wrapper.find('audio').element
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C02-gxzf.flac')

    await versions[1].find('.play-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('audio').element).toBe(audio)
    expect(wrapper.find('audio').attributes('src')).toBe('/audio/CN-C02-xuexi-chorus.m4a')
    expect(wrapper.find('.player-title').text()).toBe('我们的田野')
    expect(wrapper.find('.player-file').text()).toContain('公开视频原声音轨 · 童声合唱')
    expect(wrapper.find('.player-kicker').text()).not.toContain('待核验')

    await wrapper.find('.player-close').trigger('click')
    await flushPromises()
    expect(wrapper.find('.audio-player').attributes('hidden')).not.toBeUndefined()
    expect(wrapper.find('audio').attributes('src')).toBeUndefined()
    wrapper.unmount()
  })
})
