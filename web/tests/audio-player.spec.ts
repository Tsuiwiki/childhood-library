import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClAudioPlayer, { type AudioPlayerTrack } from '../src/components/ClAudioPlayer.vue'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'

function localTrack(overrides: Partial<AudioPlayerTrack> = {}): AudioPlayerTrack {
  return {
    id: 'CN-C01',
    title: '让我们荡起双桨',
    source: 'audio/CN-C01-original.mp3',
    kicker: '内部经典录音 · 权利待核验 · 内部原型',
    fileLabel: '经典童声合唱（完整歌曲） · 内部研究试听',
    kind: 'sample',
    ...overrides,
  }
}

describe('ClAudioPlayer', () => {
  beforeEach(() => {
    useAudioPlayer().closePlayer()
    useAudioPlayer().loopMode.value = 'list'
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  })

  afterEach(() => {
    document.body.classList.remove('audio-player-open')
    document.body.innerHTML = ''
  })

  it('stays hidden without a track and opens with the original player content', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const wrapper = mount(ClAudioPlayer, { props: { track: null } })
    expect(wrapper.find('aside').attributes('hidden')).not.toBeUndefined()
    expect(play).not.toHaveBeenCalled()

    await wrapper.setProps({ track: localTrack() })
    await flushPromises()

    expect(wrapper.find('aside').attributes('hidden')).toBeUndefined()
    expect(wrapper.find('.player-title').text()).toBe('让我们荡起双桨')
    expect(wrapper.find('.player-kicker').text()).toBe('童年音乐馆')
    expect(wrapper.find('.player-file').text()).toContain('经典童声合唱')
    expect(wrapper.text()).not.toContain('权利待核验')
    expect(wrapper.text()).not.toContain('内部')
    expect(wrapper.find('audio').attributes('src')).toBe('audio/CN-C01-original.mp3')
    expect(wrapper.find('audio').attributes('controls')).toBeUndefined()
    expect(wrapper.find('[aria-label="暂停"]').exists()).toBe(true)
    expect(wrapper.find('input[aria-label="播放进度"]').exists()).toBe(true)
    expect(wrapper.find('input[aria-label="音量"]').exists()).toBe(true)
    expect(wrapper.find('audio').attributes('preload')).toBe('metadata')
    expect(document.body.classList.contains('audio-player-open')).toBe(true)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('changes the source when another recording is selected', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load')
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack() } })
    await flushPromises()

    await wrapper.setProps({
      track: localTrack({
        id: 'CN-C02',
        title: '我们的田野',
        source: 'audio/CN-C02-gxzf.flac',
      }),
    })
    await flushPromises()

    expect(wrapper.find('.player-title').text()).toBe('我们的田野')
    expect(wrapper.find('audio').attributes('src')).toBe('audio/CN-C02-gxzf.flac')
    // 初次挂载没有旧音源可清理；只有真正换歌时才 pause + load。
    expect(pause).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('closes by pausing, removing src, reloading, clearing errors and restoring focus', async () => {
    const trigger = document.createElement('button')
    trigger.dataset.audioPlay = ''
    trigger.dataset.workId = 'CN-C01'
    document.body.append(trigger)
    trigger.focus()

    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load')
    const wrapper = mount(ClAudioPlayer, {
      props: { track: localTrack() },
      attachTo: document.body,
    })
    await flushPromises()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(new Error('blocked'))
    await wrapper.setProps({ track: localTrack({ source: 'audio/retry.mp3' }) })
    await flushPromises()
    expect(wrapper.find('.player-error').text()).not.toBe('')

    await wrapper.find('.player-close').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.find('aside').attributes('hidden')).not.toBeUndefined()
    expect(wrapper.find('audio').attributes('src')).toBeUndefined()
    expect(wrapper.find('.player-error').text()).toBe('')
    expect(wrapper.find('.player-error').attributes('hidden')).not.toBeUndefined()
    expect(document.body.classList.contains('audio-player-open')).toBe(false)
    expect(pause).toHaveBeenCalled()
    expect(load).toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
    wrapper.unmount()
  })

  it.each([
    ['local', '无法播放这个本地文件。请确认浏览器支持其编码，或换一份音频。'],
    ['sample', '无法播放这首歌曲。请检查网络连接，或稍后再试。'],
  ] as const)('shows the prototype play rejection message for %s audio', async (kind, message) => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('not supported'))
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack({ kind }) } })
    await flushPromises()

    expect(wrapper.find('.player-error').text()).toBe(message)
    expect(wrapper.find('.player-error').attributes('hidden')).toBeUndefined()
    expect(wrapper.find('.player-error').attributes('role')).toBe('status')
    expect(wrapper.find('.player-error').attributes('aria-live')).toBe('polite')
  })

  it.each([
    ['local', '浏览器无法解码这个本地文件，请换一份支持的音频。'],
    ['sample', '浏览器暂时无法读取这首歌曲，请检查网络连接或稍后再试。'],
  ] as const)('shows the prototype media error message for %s audio', async (kind, message) => {
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack({ kind }) } })
    await flushPromises()
    await wrapper.find('audio').trigger('error')

    expect(wrapper.find('.player-error').text()).toBe(message)
    expect(wrapper.find('.player-error').attributes('hidden')).toBeUndefined()
  })

  it('ignores a stale play rejection after the player has closed', async () => {
    let rejectPlay: ((reason: Error) => void) | undefined
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => new Promise<void>((_resolve, reject) => {
      rejectPlay = reject
    }))
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack({ kind: 'local' }) } })
    await flushPromises()
    await wrapper.find('.player-close').trigger('click')

    rejectPlay?.(new Error('late rejection'))
    await flushPromises()

    expect(wrapper.find('.player-error').text()).toBe('')
    expect(wrapper.find('aside').attributes('hidden')).not.toBeUndefined()
  })

  it('revokes a local object URL on close and on unmount', async () => {
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const createObjectURL = vi.fn(() => 'blob:local-recording')
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })

    try {
      const blob = new Blob(['recording'], { type: 'audio/mpeg' })
      const wrapper = mount(ClAudioPlayer, {
        props: { track: localTrack({ kind: 'local', source: blob }) },
      })
      await flushPromises()
      expect(createObjectURL).toHaveBeenCalledWith(blob)
      expect(wrapper.find('audio').attributes('src')).toBe('blob:local-recording')

      await wrapper.find('.player-close').trigger('click')
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-recording')

      await wrapper.setProps({ track: localTrack({ kind: 'local', source: blob }) })
      await flushPromises()
      wrapper.unmount()
      expect(revokeObjectURL).toHaveBeenCalledTimes(2)
      expect(document.body.classList.contains('audio-player-open')).toBe(false)
    } finally {
      if (createDescriptor) Object.defineProperty(URL, 'createObjectURL', createDescriptor)
      else Reflect.deleteProperty(URL, 'createObjectURL')
      if (revokeDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor)
      else Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })

  it('emits playlist navigation and advances when the current recording ends', async () => {
    const wrapper = mount(ClAudioPlayer, {
      props: { track: localTrack(), playlistPosition: 1, playlistLength: 2 },
    })
    await flushPromises()

    expect(wrapper.find('.playlist-status').text()).toBe('循环列表 · 1 / 2')
    expect(wrapper.find('audio').attributes('loop')).toBeUndefined()
    await wrapper.find('[aria-label="播放列表上一首"]').trigger('click')
    expect(wrapper.emitted('previous')).toHaveLength(1)
    await wrapper.find('[aria-label="播放列表下一首"]').trigger('click')
    expect(wrapper.emitted('next')).toHaveLength(1)

    await wrapper.find('audio').trigger('ended')
    expect(wrapper.emitted('next')).toHaveLength(1)
    expect(wrapper.emitted('ended')).toHaveLength(1)
  })

  it('does not turn a single recording into a playlist or auto-advance it', async () => {
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack() } })
    await flushPromises()

    expect(wrapper.find('.playlist-controls').exists()).toBe(false)
    await wrapper.find('audio').trigger('ended')
    expect(wrapper.emitted('next')).toBeUndefined()
    expect(wrapper.emitted('ended')).toHaveLength(1)
  })

  it('seeks and changes volume without replacing the audio element', async () => {
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack() } })
    await flushPromises()
    const audio = wrapper.find('audio').element as HTMLAudioElement
    Object.defineProperty(audio, 'duration', { configurable: true, value: 125 })
    await wrapper.find('audio').trigger('loadedmetadata')

    const progress = wrapper.find('input[aria-label="播放进度"]')
    expect(wrapper.find('.player-timeline').text()).toContain('2:05')
    await progress.setValue('42')
    expect(audio.currentTime).toBe(42)
    expect(wrapper.find('.player-timeline').text()).toContain('0:42')

    await wrapper.find('input[aria-label="音量"]').setValue('0.35')
    expect(audio.volume).toBe(0.35)
    await wrapper.find('[aria-label="静音"]').trigger('click')
    expect(audio.muted).toBe(true)
    await wrapper.find('[aria-label="取消静音"]').trigger('click')
    expect(audio.muted).toBe(false)
    expect(audio.volume).toBe(0.35)
  })

  it('opens the real playlist and selects a track', async () => {
    const second = localTrack({ id: 'CN-C02', title: '我们的田野', source: 'audio/CN-C02.flac' })
    const wrapper = mount(ClAudioPlayer, {
      props: {
        track: localTrack(),
        playlist: [localTrack(), second],
        playlistIndex: 0,
        playlistPosition: 1,
        playlistLength: 2,
      },
    })
    await flushPromises()
    await wrapper.find('.player-list-toggle').trigger('click')
    const options = wrapper.findAll('.player-playlist button')
    expect(options).toHaveLength(2)
    expect(options[0]!.attributes('aria-current')).toBe('true')
    await options[1]!.trigger('click')
    expect(wrapper.emitted('selectTrack')).toEqual([[1]])
  })

  it('restarts the current recording in single-song mode', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const wrapper = mount(ClAudioPlayer, { props: { track: localTrack(), loopMode: 'single' } })
    await flushPromises()
    const audio = wrapper.find('audio')
    expect(audio.attributes('loop')).not.toBeUndefined()
    ;(audio.element as HTMLAudioElement).currentTime = 30
    await audio.trigger('ended')
    await flushPromises()
    expect((audio.element as HTMLAudioElement).currentTime).toBe(0)
    expect(play).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('ended')).toBeUndefined()
  })

  it('cycles list, single and sequence modes, stopping at the end in sequence mode', () => {
    const player = useAudioPlayer()
    const second = localTrack({ id: 'CN-C02', title: '我们的田野', source: 'audio/CN-C02.flac' })
    player.playPlaylist([localTrack(), second])
    player.selectTrack(1)
    player.handleTrackEnded()
    expect(player.selectedTrack.value?.id).toBe('CN-C01')

    player.cycleLoopMode()
    expect(player.loopMode.value).toBe('single')
    player.selectTrack(1)
    player.handleTrackEnded()
    expect(player.selectedTrack.value?.id).toBe('CN-C02')

    player.cycleLoopMode()
    expect(player.loopMode.value).toBe('sequence')
    player.handleTrackEnded()
    expect(player.selectedTrack.value?.id).toBe('CN-C02')
    player.cycleLoopMode()
    expect(player.loopMode.value).toBe('list')
  })
})
