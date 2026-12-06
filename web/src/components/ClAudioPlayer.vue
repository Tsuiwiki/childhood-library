<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'

export type AudioPlayerKind = 'local' | 'sample' | 'catalog'
export type AudioLoopMode = 'list' | 'single' | 'sequence'

export interface AudioPlayerTrack {
  id: string
  title: string
  source: string | Blob
  kicker: string
  fileLabel: string
  kind: AudioPlayerKind
}

const { attachAudioElement: registerAudioElement } = useAudioPlayer()

const props = withDefaults(defineProps<{
  track: AudioPlayerTrack | null
  playlist?: AudioPlayerTrack[]
  playlistIndex?: number
  playlistPosition?: number
  playlistLength?: number
  loopMode?: AudioLoopMode
}>(), {
  playlist: () => [],
  playlistIndex: 0,
  playlistPosition: 0,
  playlistLength: 0,
  loopMode: 'list',
})
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'next'): void
  (e: 'previous'): void
  (e: 'ended'): void
  (e: 'selectTrack', index: number): void
  (e: 'cycleLoop'): void
}>()

const LOOP_LABELS: Record<AudioLoopMode, string> = {
  list: '列表循环',
  single: '单曲循环',
  sequence: '顺序播放',
}
const BACKSTAGE_TEXT = /待授权|待核验|待采集|权利|内部|不上传|不发布/

const audioElement = ref<HTMLAudioElement | null>(null)
const current = ref<AudioPlayerTrack | null>(null)
const playerError = ref('')
const isPlaying = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(1)
const muted = ref(false)
const playlistOpen = ref(false)
const loopLabel = computed(() => LOOP_LABELS[props.loopMode])
const currentKicker = computed(() => readerText(current.value?.kicker) || '童年音乐馆')
const currentFileLabel = computed(() => readerText(current.value?.fileLabel))

let mounted = false
let objectUrl: string | null = null
let requestSerial = 0
let returnFocus: HTMLElement | null = null
let audibleVolume = 1

function readerText(value: string | undefined): string {
  return (value ?? '')
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part && !BACKSTAGE_TEXT.test(part))
    .join(' · ')
}

function formatTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0:00'
  const seconds = Math.floor(value % 60).toString().padStart(2, '0')
  const minutes = Math.floor(value / 60)
  return `${minutes}:${seconds}`
}

function clearAudioSource() {
  const audio = audioElement.value
  if (!audio || (!audio.getAttribute('src') && !objectUrl)) return

  requestSerial += 1
  audio.pause()
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = null
  audio.removeAttribute('src')
  audio.load()
  isPlaying.value = false
  currentTime.value = 0
  duration.value = 0
}

function restoreTriggerFocus(previousId: string | undefined, focusTarget: HTMLElement | null) {
  if (focusTarget?.isConnected && focusTarget.getClientRects().length) {
    focusTarget.focus()
    return
  }
  if (!previousId) return

  const cardButton = Array.from(document.querySelectorAll<HTMLElement>('[data-audio-play]'))
    .find((button) => button.dataset.workId === previousId)
  cardButton?.focus()
}

function closeAudioPlayer(restoreFocus = true) {
  const previousId = current.value?.id
  const focusTarget = returnFocus
  clearAudioSource()
  current.value = null
  playerError.value = ''
  playlistOpen.value = false
  document.body.classList.remove('audio-player-open')
  returnFocus = null
  if (restoreFocus) restoreTriggerFocus(previousId, focusTarget)
}

function isSameSource(track: AudioPlayerTrack) {
  return current.value?.id === track.id
    && current.value.kind === track.kind
    && current.value.source === track.source
    && Boolean(audioElement.value?.getAttribute('src'))
}

async function playAudio(track: AudioPlayerTrack | null) {
  const audio = audioElement.value
  if (!audio) return
  if (!track) {
    closeAudioPlayer(false)
    return
  }

  if (!current.value && document.activeElement instanceof HTMLElement) {
    returnFocus = document.activeElement
  }

  if (!isSameSource(track)) {
    clearAudioSource()
    current.value = track
    if (track.source instanceof Blob) {
      objectUrl = URL.createObjectURL(track.source)
      audio.src = objectUrl
    } else {
      audio.src = track.source
    }
  } else {
    current.value = track
  }

  document.body.classList.add('audio-player-open')
  playerError.value = ''
  const serial = ++requestSerial
  try {
    await audio.play()
    if (serial === requestSerial) isPlaying.value = true
  } catch {
    if (serial !== requestSerial || current.value?.id !== track.id) return
    isPlaying.value = false
    playerError.value = track.kind === 'local'
      ? '无法播放这个本地文件。请确认浏览器支持其编码，或换一份音频。'
      : '无法播放这首歌曲。请检查网络连接，或稍后再试。'
  }
}

function onTogglePlayback() {
  if (!current.value) return
  if (isPlaying.value) {
    audioElement.value?.pause()
    isPlaying.value = false
    return
  }
  void playAudio(current.value)
}

function onClose() {
  closeAudioPlayer()
  emit('close')
}

function onEnded() {
  const audio = audioElement.value
  isPlaying.value = false
  if (props.loopMode === 'single' && audio && current.value) {
    audio.currentTime = 0
    void playAudio(current.value)
    return
  }
  emit('ended')
}

function onAudioError() {
  const audio = audioElement.value
  if (!audio?.getAttribute('src') || !current.value) return
  isPlaying.value = false
  playerError.value = current.value.kind === 'local'
    ? '浏览器无法解码这个本地文件，请换一份支持的音频。'
    : '浏览器暂时无法读取这首歌曲，请检查网络连接或稍后再试。'
}

function onLoadedMetadata() {
  const audio = audioElement.value
  if (!audio) return
  duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
  currentTime.value = Number.isFinite(audio.currentTime) ? audio.currentTime : 0
}

function onTimeUpdate() {
  const value = audioElement.value?.currentTime ?? 0
  currentTime.value = Number.isFinite(value) ? value : 0
}

function onSeek(event: Event) {
  const audio = audioElement.value
  if (!audio || !duration.value) return
  const next = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(next)) return
  audio.currentTime = next
  currentTime.value = next
}

function syncVolume() {
  const audio = audioElement.value
  if (!audio) return
  volume.value = audio.volume
  muted.value = audio.muted || audio.volume === 0
  if (audio.volume > 0) audibleVolume = audio.volume
}

function onVolumeInput(event: Event) {
  const audio = audioElement.value
  if (!audio) return
  const next = Math.min(1, Math.max(0, Number((event.target as HTMLInputElement).value)))
  if (!Number.isFinite(next)) return
  audio.volume = next
  audio.muted = next === 0
  syncVolume()
}

function toggleMute() {
  const audio = audioElement.value
  if (!audio) return
  if (audio.muted || audio.volume === 0) {
    audio.volume = audibleVolume || 1
    audio.muted = false
  } else {
    audio.muted = true
  }
  syncVolume()
}

watch(() => props.track, (track) => {
  if (mounted) void playAudio(track)
})

onMounted(() => {
  mounted = true
  syncVolume()
  registerAudioElement(audioElement.value)
  if (props.track) void playAudio(props.track)
})

onBeforeUnmount(() => {
  mounted = false
  closeAudioPlayer(false)
  registerAudioElement(null)
})
</script>

<template>
  <aside class="audio-player" aria-label="歌曲播放器" :hidden="!current">
    <div class="player-inner">
      <div class="player-copy">
        <span class="player-kicker">{{ currentKicker }}</span>
        <strong class="player-title">{{ current?.title }}</strong>
        <span v-if="currentFileLabel" class="player-file">{{ currentFileLabel }}</span>
      </div>
      <div class="player-media">
        <div class="player-transport" role="group" aria-label="播放控制">
          <button v-if="playlistLength" class="player-step" type="button" aria-label="播放列表上一首" @click="emit('previous')">上一首</button>
          <button class="player-toggle" type="button" :aria-label="isPlaying ? '暂停' : '播放'" @click="onTogglePlayback">
            {{ isPlaying ? '暂停' : '播放' }}
          </button>
          <button v-if="playlistLength" class="player-step" type="button" aria-label="播放列表下一首" @click="emit('next')">下一首</button>
          <span v-if="playlistLength" class="playlist-status" aria-live="polite">循环列表 · {{ playlistPosition }} / {{ playlistLength }}</span>
          <button
            class="player-loop"
            type="button"
            :aria-label="`循环模式：${loopLabel}，点击切换`"
            @click="emit('cycleLoop')"
          >{{ loopLabel }}</button>
          <button
            v-if="playlistLength"
            class="player-list-toggle"
            type="button"
            aria-controls="player-playlist"
            :aria-expanded="playlistOpen"
            @click="playlistOpen = !playlistOpen"
          >播放列表 {{ playlistPosition }} / {{ playlistLength }}</button>
        </div>
        <div class="player-timeline">
          <span>{{ formatTime(currentTime) }}</span>
          <input
            type="range"
            aria-label="播放进度"
            min="0"
            :max="duration"
            step="0.1"
            :value="currentTime"
            :disabled="!duration"
            @input="onSeek"
          >
          <span>{{ formatTime(duration) }}</span>
        </div>
        <div class="player-volume">
          <button type="button" :aria-label="muted ? '取消静音' : '静音'" @click="toggleMute">{{ muted ? '取消静音' : '静音' }}</button>
          <input
            type="range"
            aria-label="音量"
            min="0"
            max="1"
            step="0.05"
            :value="volume"
            @input="onVolumeInput"
          >
        </div>
        <ol v-if="playlistOpen && playlistLength" id="player-playlist" class="player-playlist" aria-label="当前播放列表">
          <li v-for="(item, index) in playlist" :key="`${item.id}-${item.source}`">
            <button
              type="button"
              :class="{ 'is-current': index === playlistIndex }"
              :aria-current="index === playlistIndex ? 'true' : undefined"
              @click="emit('selectTrack', index)"
            >{{ item.title }}</button>
          </li>
        </ol>
        <audio
          ref="audioElement"
          class="player-audio"
          preload="metadata"
          aria-label="当前歌曲音频"
          :loop="loopMode === 'single'"
          @loadedmetadata="onLoadedMetadata"
          @durationchange="onLoadedMetadata"
          @timeupdate="onTimeUpdate"
          @play="isPlaying = true"
          @pause="isPlaying = false"
          @volumechange="syncVolume"
          @ended="onEnded"
          @error="onAudioError"
        ></audio>
      </div>
      <button class="dialog-close player-close" type="button" aria-label="关闭播放器" @click="onClose">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19" /></svg>
      </button>
      <p class="player-error" role="status" aria-live="polite" :hidden="!playerError">{{ playerError }}</p>
    </div>
  </aside>
</template>

<style scoped>
/* Visual and interaction baseline: design-demos/works.html L522-L548, L683-L689. */
:global(body.audio-player-open) { padding-bottom: 190px; }
.audio-player {
  position: fixed;
  z-index: 40;
  right: 0;
  bottom: 0;
  left: 0;
  border-top: var(--line);
  background: var(--yellow);
  box-shadow: 0 -5px 0 rgba(25, 25, 23, .18); /* taste-skill-ignore: 固定底栏沿用原型顶部硬阴影。 */
}
.player-inner {
  width: min(calc(100% - 48px), 1240px);
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(160px, 0.8fr) minmax(0, 2.2fr) 48px;
  align-items: start;
  gap: 12px 16px;
  margin-inline: auto;
  padding-block: 12px;
}
.player-copy { min-width: 0; padding-top: 4px; }
.player-kicker { display: block; margin-bottom: 2px; font-size: 12px; font-weight: 900; }
.player-title { display: block; font-family: var(--serif); font-size: 20px; font-weight: 900; line-height: 1.35; overflow-wrap: anywhere; }
.player-file { display: block; font-size: 12px; font-weight: 700; overflow-wrap: anywhere; }
.player-media { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; }
.player-transport { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.player-step, .player-toggle, .player-loop, .player-list-toggle, .player-volume button {
  min-height: 44px;
  padding: 7px 11px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  color: var(--ink);
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
}
.player-toggle { min-width: 64px; background: var(--ink); color: var(--paper-light); }
.player-loop { background: var(--paper); }
.player-list-toggle { background: var(--yellow); }
.playlist-status { font-size: 13px; font-weight: 900; white-space: nowrap; }
.player-timeline { min-width: 0; display: grid; grid-template-columns: 42px minmax(80px, 1fr) 42px; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; }
.player-timeline input, .player-volume input { width: 100%; min-width: 0; accent-color: var(--red); cursor: pointer; }
.player-timeline input:disabled { cursor: default; }
.player-volume { display: grid; grid-template-columns: auto 90px; align-items: center; gap: 7px; }
.player-volume button { padding-inline: 8px; }
.player-playlist { grid-column: 1 / -1; max-height: 160px; overflow: auto; margin: 0; padding: 6px; border: 2px solid var(--ink); background: var(--paper-light); list-style: none; }
.player-playlist button { width: 100%; min-height: 44px; padding: 8px 10px; border: 0; background: transparent; color: var(--ink); text-align: left; font: inherit; font-weight: 800; cursor: pointer; }
.player-playlist button:hover, .player-playlist button.is-current { background: var(--yellow); }
.player-audio { display: none; }
.dialog-close {
  min-width: 48px;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  padding: 9px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 关闭按钮沿用原型硬阴影。 */
}
.dialog-close svg { width: 22px; height: 22px; }
.player-close { align-self: center; }
.player-error { grid-column: 1 / -1; margin: -4px 0 0; color: #791b14; font-size: 16px; font-weight: 900; }

@media (max-width: 640px) {
  :global(body.audio-player-open) { padding-bottom: 360px; }
  .player-inner { width: calc(100% - 32px); grid-template-columns: minmax(0, 1fr) 48px; gap: 10px 12px; padding-block: 10px; }
  .player-copy { padding-right: 2px; }
  .player-title { font-size: 18px; }
  .player-media { grid-column: 1 / -1; grid-row: 2; }
  .player-close { grid-column: 2; grid-row: 1; }
  .player-error { grid-row: 3; }
}
</style>
