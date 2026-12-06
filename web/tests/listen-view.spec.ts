import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import ClAudioPlayer from '../src/components/ClAudioPlayer.vue'
import ListenView from '../src/views/ListenView.vue'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'
import { readerTrack } from '../src/views/readerViewModel'
import { publishedSongs } from '../src/research/readerSongs'
import { useFavorites } from '../src/composables/useFavorites'

// Same shape as App.vue: one player element next to the router view.
const Harness = defineComponent({
  components: { ListenView, ClAudioPlayer },
  setup() {
    const player = useAudioPlayer()
    return {
      track: player.selectedTrack,
      playlist: player.playlistTracks,
      index: player.currentPlaylistIndex,
      position: player.playlistPosition,
      length: player.playlistLength,
      loop: player.loopMode,
      next: player.nextTrack,
      previous: player.previousTrack,
      select: player.selectTrack,
      cycle: player.cycleLoopMode,
      ended: player.handleTrackEnded,
      close: player.closePlayer,
    }
  },
  template: `<ListenView /><ClAudioPlayer :track="track" :playlist="playlist" :playlist-index="index" :playlist-position="position" :playlist-length="length" :loop-mode="loop" @next="next" @previous="previous" @select-track="select" @cycle-loop="cycle" @ended="ended" @close="close" />`,
})

let wrapper: ReturnType<typeof mount> | undefined

function mountListen() {
  const view = mount(Harness, { attachTo: document.body })
  wrapper = view
  return view
}

beforeEach(() => {
  useAudioPlayer().closePlayer()
  useAudioPlayer().loopMode.value = 'list'
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  useAudioPlayer().closePlayer()
  document.body.innerHTML = ''
})

describe('the listening page', () => {
  it('lays out the cover, song head, transport, queue and three tabs', () => {
    const view = mountListen()

    expect(view.find('.listen-cover img').exists()).toBe(true)
    expect(view.findAll('.listen-disc')).toHaveLength(1)
    expect(view.find('.listen-disc__label img').exists()).toBe(true)
    // 唱片默认就转，不挂播放状态开关；反光扇区让旋转看得出来。
    expect(view.find('.listen-disc__shine').exists()).toBe(true)
    expect(view.find('.listen-disc').classes()).not.toContain('is-spinning')
    // 圆唱片只显示当前这一首，不做胶片格轮播。
    expect(view.find('.listen-reel__frame').exists()).toBe(false)
    // 封面插画是整块歌词区的背景，内容区铺满面板而不是缩成一个小滚动框。
    expect(view.find('.listen-panel').attributes('style')).toContain('background-image')
    expect(view.find('.listen-panel__body').exists()).toBe(true)
    expect(view.find('.listen-panel__art').exists()).toBe(false)
    expect(view.find('.listen-no').text()).toBe('CN-001')
    expect(view.find('.listen-head h1').text()).toBe('让我们荡起双桨')
    expect(view.find('.listen-artist').text()).toContain('少年广播合唱团')
    expect(view.find('.listen-progress input[aria-label="播放进度"]').exists()).toBe(true)
    expect(view.find('input[aria-label="音量"]').exists()).toBe(true)
    expect(view.findAll('.listen-controls button')).toHaveLength(6)
    expect(view.find('#listen-queue').exists()).toBe(true)
    expect(view.findAll('.listen-tabs button').map((tab) => tab.text())).toEqual(['歌词', '作品介绍', '创作背景'])
    // The one <audio> stays in the bottom-bar player; the page borrows it.
    expect(view.findAll('audio')).toHaveLength(1)
  })

  it('shows real lyrics and switches to the introduction and background tabs', async () => {
    const view = mountListen()

    expect(view.find('.listen-lyrics__lines').text()).toContain('让我们荡起双桨')
    await view.findAll('.listen-tabs button')[1]!.trigger('click')
    expect(view.find('.listen-intro').exists()).toBe(true)
    expect(view.find('.listen-intro__facts').text()).toContain('词曲')
    await view.findAll('.listen-tabs button')[2]!.trigger('click')
    expect(view.find('.listen-background').exists()).toBe(true)
    expect(view.text()).not.toContain('待核验')
    expect(view.text()).not.toMatch(/音源线索|采集状态|权利待核验/)
  })

  it('drives the shared audio element from its own transport', async () => {
    const view = mountListen()
    const player = useAudioPlayer()
    const first = readerTrack(publishedSongs[0]!.slug)!
    const second = readerTrack(publishedSongs[1]!.slug)!
    player.playPlaylist([first, second])
    await flushPromises()

    const audio = view.find('audio').element as HTMLAudioElement
    expect(audio.getAttribute('src')).toBe(first.source)
    expect(view.find('.listen-head h1').text()).toBe(publishedSongs[0]!.title)
    expect(view.findAll('#listen-queue li')).toHaveLength(2)

    await view.find('[aria-label="下一首"]').trigger('click')
    await flushPromises()
    expect(audio.getAttribute('src')).toBe(second.source)
    expect(view.find('.listen-head h1').text()).toBe(publishedSongs[1]!.title)

    // Clicking a queue row selects that track through the shared playlist.
    await view.findAll('.listen-queue__title')[0]!.trigger('click')
    await flushPromises()
    expect(player.selectedTrack.value?.source).toBe(first.source)

    await view.find('[aria-label="随机播放一首"]').trigger('click')
    expect(player.selectedTrack.value).toBeTruthy()
    await view.find('.listen-loop').trigger('click')
    expect(player.loopMode.value).toBe('single')
  })

  it('pauses and resumes through the same media element', async () => {
    const view = mountListen()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause')
    useAudioPlayer().playTrack(readerTrack(publishedSongs[0]!.slug)!)
    await flushPromises()

    // jsdom's media mocks don't update .paused or fire media events, so set
    // the state explicitly to prove both branches call the shared element.
    const audio = view.find('audio').element as HTMLAudioElement
    Object.defineProperty(audio, 'paused', { configurable: true, value: false })
    await view.find('.listen-play').trigger('click')
    expect(pause).toHaveBeenCalled()
    Object.defineProperty(audio, 'paused', { configurable: true, value: true })
    await view.find('.listen-play').trigger('click')
    expect(play.mock.calls.length).toBeGreaterThan(1)
  })

  it('shows whichever song is playing on the round disc', async () => {
    const view = mountListen()
    expect(view.find('.listen-disc__label img').attributes('src')).toContain('CN-C01')

    const player = useAudioPlayer()
    player.playPlaylist([readerTrack('CN-C01')!, readerTrack('CN-C02')!])
    await flushPromises()
    await view.find('[aria-label="下一首"]').trigger('click')
    await flushPromises()

    expect(view.find('.listen-head h1').text()).toBe('我们的田野')
    expect(view.find('.listen-disc__label img').attributes('src')).toContain('CN-C02')
    expect(view.find('.listen-panel').attributes('style')).toContain('CN-C02')
    expect(view.find('.listen-cover__hint').exists()).toBe(false)
    // 唱片不自动切歌，也没有胶片格可点。
    expect(view.findAll('.listen-disc button')).toHaveLength(0)
    expect(player.currentPlaylistIndex.value).toBe(1)
  })

  it('toggles a favourite from the head', async () => {
    const view = mountListen()
    const { isFavorite } = useFavorites()
    // The empty state opens on the featured song from the design, not on the
    // first row of the knowledge layer.
    const slug = 'CN-C01'

    await view.find('.listen-head__actions .listen-square').trigger('click')
    expect(isFavorite(slug)).toBe(true)
    await view.find('.listen-head__actions .listen-square').trigger('click')
    expect(isFavorite(slug)).toBe(false)
    expect(view.text()).not.toContain('权利')
  })
})
