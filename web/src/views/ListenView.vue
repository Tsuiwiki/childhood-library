<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import type { AudioPlayerTrack } from '@/components/ClAudioPlayer.vue'
import { useFavorites } from '@/composables/useFavorites'
import { publishedSongBySlug, publishedSongs, type PublishedSong } from '@/research/readerSongs'
import { songBySlug } from '@/research/songKnowledge'
import { readerEra, readerTrack } from './readerViewModel'

/**
 * 整页播放界面。
 *
 * 全站只有一个 <audio>，挂在 App.vue 的 ClAudioPlayer 里。这里通过
 * composable 暴露的引用直接读它、控它，不再造第二个音频元素：
 * 从目录点开这个页面时，正在放的歌不会断。
 */
const player = useAudioPlayer()
const { isFavorite, toggleFavorite, syncFavorites } = useFavorites()
const audioElement = player.audioElement

const LOOP_LABELS = { list: '列表循环', single: '单曲循环', sequence: '顺序播放' } as const
const LOOP_HINTS = { list: '列表循环，点击切换', single: '单曲循环，点击切换', sequence: '顺序播放，点击切换' } as const

// 播放轨道与正式发布歌曲之间唯一的桥梁是音频地址，不用歌名猜。
const songBySource = new Map<string, PublishedSong>()
for (const song of publishedSongs) {
  const track = readerTrack(song.slug)
  if (track && typeof track.source === 'string') songBySource.set(track.source, song)
}
function songForTrack(track: AudioPlayerTrack | null): PublishedSong | undefined {
  return track && typeof track.source === 'string' ? songBySource.get(track.source) : undefined
}

// 空状态与推荐队列按设计稿的固定曲序走，不用知识层内部顺序。
const FEATURED_ORDER = [
  'CN-C01', 'CN-C02', 'CN-C03', 'CN-C10', 'CN-C11', 'CN-C05',
  'CN-C04', 'CN-C06', 'CN-C07', 'CN-C08', 'CN-C09', 'CN-C12',
]
const RECOMMENDED: PublishedSong[] = [
  ...FEATURED_ORDER.map((slug) => publishedSongBySlug(slug)).filter((song): song is PublishedSong => Boolean(song)),
  ...publishedSongs.filter((song) => !FEATURED_ORDER.includes(song.slug)),
].slice(0, 12)
const FEATURED = RECOMMENDED[0]

const currentSong = computed(() => songForTrack(player.selectedTrack.value) ?? FEATURED)
const knowledge = computed(() => songBySlug(currentSong.value?.slug ?? ''))
const hasTrack = computed(() => Boolean(player.selectedTrack.value))
const coverUrl = computed(() => currentSong.value?.cover ? `/${currentSong.value.cover}` : '')

/** 有真实播放队列时用队列；没有时用推荐曲序，点一首就把它变成队列。 */
const queueSongs = computed<(PublishedSong | undefined)[]>(() => {
  if (player.playlistLength.value > 0) {
    return player.playlistTracks.value.map((track) => songForTrack(track))
  }
  return RECOMMENDED
})
const queueTitles = computed(() => queueSongs.value.map((song, index) => song?.title ?? player.playlistTracks.value[index]?.title ?? ''))
const queueDurations = computed(() => queueSongs.value.map((song) => song?.duration ?? ''))

const isPlaying = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(1)
const muted = ref(false)

function readAudio(el: HTMLAudioElement): void {
  isPlaying.value = !el.paused && !el.ended
  currentTime.value = Number.isFinite(el.currentTime) ? el.currentTime : 0
  duration.value = Number.isFinite(el.duration) ? el.duration : 0
  volume.value = el.volume
  muted.value = el.muted || el.volume === 0
}

// 底栏播放器比本页晚挂载，所以用 watch 等它把 <audio> 交出来。
watch(audioElement, (el, _previous, onCleanup) => {
  if (!el) return
  const sync = () => readAudio(el)
  const events = ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange', 'volumechange', 'ended']
  for (const event of events) el.addEventListener(event, sync)
  sync()
  onCleanup(() => {
    for (const event of events) el.removeEventListener(event, sync)
  })
}, { immediate: true })

function formatTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '00:00'
  const seconds = Math.floor(value % 60).toString().padStart(2, '0')
  const minutes = Math.floor(value / 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}

const progress = computed(() => duration.value ? Math.min(100, currentTime.value / duration.value * 100) : 0)
const fillStyle = (percent: number) => ({
  background: `linear-gradient(to right, var(--yellow) 0%, var(--yellow) ${percent}%, var(--ink) ${percent}%, var(--ink) 100%)`,
})

function togglePlayback(): void {
  const el = audioElement.value
  if (!el) return
  if (el.paused) void el.play().catch(() => {})
  else el.pause()
}
function seekTo(event: Event): void {
  const el = audioElement.value
  const next = Number((event.target as HTMLInputElement).value)
  if (!el || !Number.isFinite(next) || !duration.value) return
  el.currentTime = next
  currentTime.value = next
}
function setVolume(event: Event): void {
  const el = audioElement.value
  const next = Math.min(1, Math.max(0, Number((event.target as HTMLInputElement).value)))
  if (!el || !Number.isFinite(next)) return
  el.volume = next
  el.muted = next === 0
}
let audibleVolume = 1
function toggleMute(): void {
  const el = audioElement.value
  if (!el) return
  if (el.muted || el.volume === 0) {
    el.volume = audibleVolume || 1
    el.muted = false
  } else {
    audibleVolume = el.volume
    el.muted = true
  }
}
function shuffle(): void {
  const length = player.playlistLength.value
  if (length < 2) return
  const current = player.currentPlaylistIndex.value
  let next = current
  while (next === current) next = Math.floor(Math.random() * length)
  player.selectTrack(next)
}
function playRecommended(): void {
  const track = readerTrack(currentSong.value?.slug ?? '')
  if (track) player.playTrack(track)
}
function selectQueue(index: number): void {
  if (player.playlistLength.value === 0) {
    const tracks = RECOMMENDED
      .map((song) => readerTrack(song.slug))
      .filter((track): track is NonNullable<typeof track> => Boolean(track))
    if (!tracks.length) return
    player.playPlaylist(tracks)
  }
  player.selectTrack(index)
}

/* ---- 封面胶片：一格一格自动走带，点一格切歌 ---- */
const reelEl = ref<HTMLElement | null>(null)
const reelHover = ref(false)
const reelIndex = ref(0)
let reelTimer: number | undefined

function isCurrentFrame(index: number): boolean {
  return hasTrack.value
    ? player.playlistLength.value > 0 && index === player.currentPlaylistIndex.value
    : index === 0
}
function scrollReelTo(index: number): void {
  const strip = reelEl.value
  const frame = strip?.querySelectorAll<HTMLElement>('.listen-reel__frame')[index]
  if (!strip || !frame) return
  strip.scrollLeft = Math.max(0, frame.offsetLeft - (strip.clientWidth - frame.clientWidth) / 2)
  reelIndex.value = index
}
function advanceReel(): void {
  const count = queueSongs.value.length
  if (!count || reelHover.value || document.hidden) return
  scrollReelTo((reelIndex.value + 1) % count)
}
function selectReelFrame(index: number): void {
  selectQueue(index)
  scrollReelTo(index)
}
watch(() => player.currentPlaylistIndex.value, (index) => {
  if (player.playlistLength.value > 0) void nextTick(() => scrollReelTo(index))
})
watch(() => queueSongs.value.length, () => { void nextTick(() => scrollReelTo(reelIndex.value)) })

type Tab = 'lyrics' | 'intro' | 'background'
const activeTab = ref<Tab>('lyrics')
const tabs: { id: Tab; label: string }[] = [
  { id: 'lyrics', label: '歌词' },
  { id: 'intro', label: '作品介绍' },
  { id: 'background', label: '创作背景' },
]
const lyrics = computed(() => knowledge.value?.lyrics ?? [])
const lyricsTitle = computed(() => knowledge.value?.lyricsTitle ?? '歌词')
const lyricsNote = computed(() => knowledge.value?.lyricsNote ?? '')
const background = computed(() => knowledge.value?.clue?.background ?? '')
const introFacts = computed<[string, string][]>(() => {
  const song = knowledge.value
  if (!song) return []
  const facts: [string, string][] = []
  const add = (label: string, value?: string): void => {
    if (value) facts.push([label, value])
  }
  add('词曲', song.clue?.credits)
  add('年代', readerEra(currentSong.value?.era))
  add('演唱', song.author)
  add('流传地区', song.regions.join('、'))
  add('歌曲类型', song.types.join('、'))
  return facts
})

onMounted(() => {
  syncFavorites()
  reelTimer = window.setInterval(advanceReel, 4200)
})
onBeforeUnmount(() => {
  if (reelTimer !== undefined) window.clearInterval(reelTimer)
})
</script>

<template>
  <div class="listen-page">
    <div class="shell listen-shell">
      <div class="listen-stage">
        <figure class="listen-cover">
          <div class="listen-reel" @mouseenter="reelHover = true" @mouseleave="reelHover = false">
            <div class="listen-reel__holes" aria-hidden="true"></div>
            <div ref="reelEl" class="listen-reel__frames" aria-label="封面胶片">
              <button
                v-for="(song, index) in queueSongs" :key="`reel-${song?.slug ?? 'track'}-${index}`"
                type="button" class="listen-reel__frame"
                :class="{ 'is-current': isCurrentFrame(index) }"
                :aria-label="`切换到《${queueTitles[index]}》`"
                :aria-current="isCurrentFrame(index) ? 'true' : undefined"
                @click="selectReelFrame(index)"
              >
                <img v-if="song?.cover" :src="`/${song.cover}`" :alt="song.coverAlt ?? `《${song.title}》封面`" width="800" height="600">
                <span v-else class="listen-reel__blank">{{ song?.title?.slice(0, 1) ?? '♪' }}</span>
                <span class="listen-reel__label">{{ String(index + 1).padStart(2, '0') }} {{ queueTitles[index] }}</span>
                <span v-if="isCurrentFrame(index)" class="listen-reel__mark" aria-hidden="true">▶</span>
              </button>
            </div>
            <div class="listen-reel__holes" aria-hidden="true"></div>
          </div>
          <figcaption v-if="!hasTrack" class="listen-cover__hint">还没有开始播放 · 点一格胶片开始听</figcaption>
        </figure>

        <section class="listen-main" aria-label="正在播放">
          <header class="listen-head">
            <div class="listen-head__text">
              <span v-if="currentSong?.cardNo" class="listen-no">{{ currentSong.cardNo }}</span>
              <h1>{{ currentSong?.title }}</h1>
              <p v-if="currentSong?.artist" class="listen-artist">{{ currentSong.artist }}</p>
              <button v-if="!hasTrack" type="button" class="listen-start" @click="playRecommended">▶ 播放这首歌</button>
            </div>
            <div class="listen-head__actions">
              <button
                type="button"
                class="listen-square"
                :aria-pressed="isFavorite(currentSong?.slug ?? '')"
                :aria-label="isFavorite(currentSong?.slug ?? '') ? '取消收藏' : '收藏这首歌'"
                @click="currentSong && toggleFavorite(currentSong.slug)"
              >
                <svg viewBox="0 0 24 24" :fill="isFavorite(currentSong?.slug ?? '') ? 'var(--red)' : 'none'" stroke="var(--red)" stroke-width="2" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.4A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.6C19 15.6 12 20 12 20Z" /></svg>
                <span>{{ isFavorite(currentSong?.slug ?? '') ? '已收藏' : '收藏' }}</span>
              </button>
              <a class="listen-square" href="#listen-queue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h12M4 11h12M4 16h7M18 13v7" /><path d="m18 13 3-1v4" /></svg>
                <span>播放列表</span>
              </a>
            </div>
          </header>

          <div class="listen-transport">
            <div class="listen-progress">
              <span class="listen-time">{{ formatTime(currentTime) }}</span>
              <input
                type="range" aria-label="播放进度" min="0" :max="duration || 1" step="0.1"
                :value="currentTime" :style="fillStyle(progress)" :disabled="!duration"
                @input="seekTo"
              >
              <span class="listen-time">{{ formatTime(duration) }}</span>
            </div>
            <div class="listen-controls" role="group" aria-label="播放控制">
              <button type="button" class="listen-icon" aria-label="随机播放一首" :disabled="player.playlistLength.value < 2" @click="shuffle">
                <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h4.5c4 0 6 4 9.5 6.5C20 16 22 20 25 20" /><path d="M3 20h4.5c3.6 0 5.5-3 8.2-5.4" /><path d="M20 7h5l-3-3M20 7l5 4" /><path d="m22 17 3 3-3 3" /></svg>
              </button>
              <button type="button" class="listen-icon" aria-label="上一首" :disabled="!player.playlistLength.value" @click="player.previousTrack()">
                <svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M7 5h3v18H7zM24 5v18L11 14z" /></svg>
              </button>
              <button type="button" class="listen-play" :aria-label="isPlaying ? '暂停' : '播放'" :disabled="!hasTrack" @click="togglePlayback">
                <svg v-if="isPlaying" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M7 5h5v18H7zM16 5h5v18h-5z" /></svg>
                <svg v-else viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M8 4v20l16-10z" /></svg>
              </button>
              <button type="button" class="listen-icon" aria-label="下一首" :disabled="!player.playlistLength.value" @click="player.nextTrack()">
                <svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M18 5h3v18h-3zM4 5v18l13-9z" /></svg>
              </button>
              <button type="button" class="listen-icon listen-loop" :aria-label="LOOP_HINTS[player.loopMode.value]" :title="LOOP_LABELS[player.loopMode.value]" @click="player.cycleLoopMode()">
                <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12V9a4 4 0 0 1 4-4h12l-3-3M23 16v3a4 4 0 0 1-4 4H7l3 3" /></svg>
                <span v-if="player.loopMode.value === 'single'" class="listen-loop__one">1</span>
              </button>
              <span class="listen-controls__rule" aria-hidden="true"></span>
              <button type="button" class="listen-icon listen-volume-icon" :aria-label="muted ? '取消静音' : '静音'" @click="toggleMute">
                <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h4l6-5v16l-6-5H4z" /><path d="M18 10a5 5 0 0 1 0 8M21 7a9 9 0 0 1 0 14" /><path v-if="muted" d="M19 11l6 6M25 11l-6 6" /></svg>
              </button>
              <input
                type="range" class="listen-volume" aria-label="音量" min="0" max="1" step="0.05"
                :value="muted ? 0 : volume" :style="fillStyle(muted ? 0 : volume * 100)" @input="setVolume"
              >
            </div>
          </div>
        </section>
      </div>

      <div class="listen-lower">
        <section id="listen-queue" class="listen-queue" aria-label="歌曲播放队列">
          <h2>播放列表 <span>({{ queueSongs.length }})</span></h2>
          <ol class="listen-queue__list">
            <li v-for="(song, index) in queueSongs" :key="`${song?.slug ?? 'track'}-${index}`" :class="{ 'is-current': hasTrack && index === player.currentPlaylistIndex.value && player.playlistLength.value > 0 }">
              <span class="listen-queue__no">
                <svg v-if="hasTrack && index === player.currentPlaylistIndex.value && player.playlistLength.value > 0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="1" y="6" width="3" height="7" /><rect x="6" y="2" width="3" height="11" /><rect x="11" y="4" width="3" height="9" /></svg>
                <template v-else>{{ String(index + 1).padStart(2, '0') }}</template>
              </span>
              <button type="button" class="listen-queue__title" :aria-label="`播放《${queueTitles[index]}》`" @click="selectQueue(index)">{{ queueTitles[index] }}</button>
              <span class="listen-queue__time">{{ queueDurations[index] }}</span>
              <button
                v-if="song" type="button" class="listen-queue__heart"
                :aria-label="isFavorite(song.slug) ? `取消收藏《${song.title}》` : `收藏《${song.title}》`"
                :aria-pressed="isFavorite(song.slug)"
                @click="toggleFavorite(song.slug)"
              >
                <svg viewBox="0 0 24 24" :fill="isFavorite(song.slug) ? 'var(--red)' : 'none'" :stroke="isFavorite(song.slug) ? 'var(--red)' : 'currentColor'" stroke-width="1.8" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.4A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.6C19 15.6 12 20 12 20Z" /></svg>
              </button>
            </li>
          </ol>
          <p v-if="!player.playlistLength.value" class="listen-queue__hint">从目录里可以连播整张歌单。</p>
        </section>

        <section class="listen-notes" aria-label="歌曲资料">
          <div class="listen-tabs" role="tablist" aria-label="歌曲资料">
            <button
              v-for="tab in tabs" :key="tab.id" type="button" role="tab"
              :aria-selected="activeTab === tab.id" :class="{ 'is-active': activeTab === tab.id }"
              @click="activeTab = tab.id"
            >{{ tab.label }}</button>
          </div>
          <div class="listen-panel" role="tabpanel" :style="coverUrl ? { backgroundImage: `url(${coverUrl})` } : undefined">
            <div v-if="activeTab === 'lyrics'" class="listen-panel__body listen-lyrics">
              <h3>{{ lyricsTitle }}</h3>
              <div v-if="lyrics.length" class="listen-lyrics__lines">
                <p v-for="(line, index) in lyrics" :key="index">{{ line }}</p>
              </div>
              <p v-else class="listen-panel__empty">这首歌暂时没有可查证的歌词。</p>
              <p v-if="lyricsNote" class="listen-lyrics__note">{{ lyricsNote }}</p>
            </div>
            <div v-else-if="activeTab === 'intro'" class="listen-panel__body listen-intro">
              <p v-if="currentSong?.story" class="listen-intro__lead">{{ currentSong.story }}</p>
              <dl v-if="introFacts.length" class="listen-intro__facts">
                <div v-for="[label, value] in introFacts" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
              </dl>
              <p v-if="!currentSong?.story && !introFacts.length" class="listen-panel__empty">这首歌暂时没有更多的作品资料。</p>
            </div>
            <div v-else class="listen-panel__body listen-background">
              <p v-if="background">{{ background }}</p>
              <p v-else class="listen-panel__empty">这首歌暂时没有可查证的背景资料。</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.listen-page {
  padding-block: 26px 54px;
  background-color: var(--paper);
  background-image: radial-gradient(circle, rgba(25, 25, 23, .14) .8px, transparent .9px);
  background-size: 9px 9px;
}
.listen-shell { width: min(calc(100% - 48px), 1040px); }
.listen-stage { display: grid; grid-template-columns: 335px minmax(0, 1fr); gap: 26px; align-items: start; }
.listen-cover {
  position: relative;
  margin: 0;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  box-shadow: 5px 5px 0 rgba(25, 25, 23, .16);
  aspect-ratio: 4 / 3;
  overflow: hidden;
}
/* 一格格胶片：上下齿孔 + 中间横向走带的封面格 */
.listen-reel { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; background: #26231d; }
.listen-reel__holes { flex: 0 0 16px; background-image: repeating-linear-gradient(90deg, var(--paper-light) 0 12px, transparent 12px 24px); background-size: 24px 10px; background-position: center; background-repeat: repeat-x; opacity: .85; }
.listen-reel__frames { position: relative; flex: 1; min-height: 0; display: flex; align-items: stretch; gap: 6px; overflow-x: auto; overflow-y: hidden; padding: 5px 6px; scroll-behavior: smooth; scrollbar-width: none; }
.listen-reel__frames::-webkit-scrollbar { display: none; }
.listen-reel__frame { position: relative; flex: 0 0 56%; min-width: 0; display: flex; padding: 0; border: 2px solid rgba(255, 250, 240, .6); background: #14120f; overflow: hidden; cursor: pointer; }
.listen-reel__frame img { display: block; width: 100%; height: 100%; object-fit: cover; }
.listen-reel__frame.is-current { border-color: var(--yellow); box-shadow: 0 0 0 2px var(--yellow); }
.listen-reel__blank { display: flex; align-items: center; justify-content: center; width: 100%; font-family: var(--serif); font-size: 48px; color: var(--yellow); }
.listen-reel__label { position: absolute; left: 0; right: 0; bottom: 0; padding: 3px 6px; background: rgba(20, 18, 15, .82); color: var(--paper-light); font-size: 11px; font-weight: 800; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.listen-reel__mark { position: absolute; top: 4px; right: 5px; padding: 1px 5px; background: var(--yellow); color: var(--ink); font-size: 11px; font-weight: 900; }
.listen-cover__hint { position: absolute; left: 0; right: 0; bottom: 0; padding: 8px; background: rgba(255, 250, 240, .92); text-align: center; font-size: 13px; font-weight: 900; }
.listen-main { min-width: 0; padding-top: 4px; }
.listen-head { display: flex; align-items: start; justify-content: space-between; gap: 18px; }
.listen-head__text { min-width: 0; }
.listen-no { display: inline-block; padding: 3px 9px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 13px; font-weight: 900; letter-spacing: .06em; }
.listen-head h1 { margin: 14px 0 8px; font-family: var(--serif); font-size: clamp(32px, 3.6vw, 46px); font-weight: 900; line-height: 1.25; letter-spacing: .02em; overflow-wrap: anywhere; }
.listen-artist { margin: 0; font-family: var(--serif); font-size: 17px; font-weight: 700; color: var(--ink-soft); }
.listen-start { margin-top: 14px; min-height: 42px; padding: 7px 14px; border: 2px solid var(--ink); background: var(--yellow); font: inherit; font-size: 14px; font-weight: 900; cursor: pointer; }
.listen-head__actions { display: flex; gap: 10px; flex: 0 0 auto; }
.listen-square {
  display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  width: 76px; min-height: 74px; padding: 8px 4px;
  border: 2px solid var(--ink); background: var(--paper-light); color: var(--ink);
  text-decoration: none; font: inherit; font-size: 13px; font-weight: 900; cursor: pointer;
}
.listen-square svg { width: 26px; height: 26px; }
.listen-square:hover { background: var(--yellow); }

.listen-transport { margin-top: 26px; }
.listen-progress { display: grid; grid-template-columns: 46px minmax(0, 1fr) 46px; align-items: center; gap: 12px; }
.listen-time { font-size: 13px; font-weight: 900; font-variant-numeric: tabular-nums; }
.listen-progress input, .listen-volume { appearance: none; -webkit-appearance: none; width: 100%; height: 6px; margin: 0; border: none; border-radius: 0; cursor: pointer; }
.listen-progress input::-webkit-slider-thumb, .listen-volume::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 15px; height: 15px; border: 2px solid var(--ink); border-radius: 50%; background: var(--paper-light); }
.listen-progress input::-moz-range-thumb, .listen-volume::-moz-range-thumb { width: 13px; height: 13px; border: 2px solid var(--ink); border-radius: 50%; background: var(--paper-light); }
.listen-progress input:disabled { cursor: default; opacity: .65; }
.listen-controls { display: flex; align-items: center; gap: 18px; margin-top: 24px; }
.listen-icon, .listen-play {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  border: 0; background: transparent; color: var(--ink); cursor: pointer; padding: 0;
}
.listen-icon { width: 40px; height: 44px; }
.listen-icon svg { width: 27px; height: 27px; }
.listen-play { width: 68px; height: 68px; border: 2px solid var(--ink); border-radius: 50%; background: var(--yellow); }
.listen-play svg { width: 28px; height: 28px; }
.listen-play:hover { background: #f7cb55; }
.listen-icon:disabled, .listen-play:disabled { opacity: .35; cursor: default; }
.listen-loop { position: relative; }
.listen-loop__one { position: absolute; right: 2px; bottom: 4px; font-size: 11px; font-weight: 900; }
.listen-controls__rule { width: 2px; height: 26px; margin-inline: 4px; background: var(--ink); }
.listen-volume-icon { width: 34px; }
.listen-volume { width: 108px; flex: 0 0 auto; }

.listen-lower { display: grid; grid-template-columns: 370px minmax(0, 1fr); gap: 22px; margin-top: 24px; align-items: stretch; }
.listen-queue, .listen-notes { min-width: 0; }
.listen-queue { border: 2px solid var(--ink); background: var(--paper-light); padding: 16px 18px 14px; }
.listen-queue h2 { margin: 0 0 10px; font-family: var(--serif); font-size: 21px; font-weight: 900; }
.listen-queue h2 span { font-family: var(--sans); font-size: 15px; font-weight: 800; }
.listen-queue__list { margin: 0; padding: 0; list-style: none; }
.listen-queue__list li { display: grid; grid-template-columns: 32px minmax(0, 1fr) 52px 26px; align-items: center; gap: 6px; min-height: 44px; border-bottom: 1px solid rgba(25, 25, 23, .2); }
.listen-queue__list li.is-current { background: var(--yellow); }
.listen-queue__no { display: inline-flex; justify-content: center; font-size: 13px; font-weight: 800; color: var(--ink-soft); }
.listen-queue__no svg { width: 14px; height: 14px; color: var(--ink); }
.listen-queue__title { min-width: 0; padding: 8px 2px; border: 0; background: transparent; color: var(--ink); text-align: left; font: inherit; font-size: 15px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.listen-queue__time { font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--ink-soft); }
.listen-queue__heart { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 34px; padding: 0; border: 0; background: transparent; color: var(--ink-soft); cursor: pointer; }
.listen-queue__heart svg { width: 18px; height: 18px; }
.listen-queue__hint { margin: 10px 0 0; font-size: 12px; color: var(--ink-soft); }

.listen-notes { display: flex; flex-direction: column; }
.listen-tabs { display: flex; gap: 0; }
.listen-tabs button { min-height: 42px; padding: 8px 20px; border: 2px solid var(--ink); border-bottom: none; background: var(--paper); font: inherit; font-family: var(--serif); font-size: 15px; font-weight: 900; cursor: pointer; }
.listen-tabs button.is-active { background: var(--yellow); }
/* 封面插画是整块歌词区的背景，不是贴在右下角的一张图；叠一层纸色让字仍可读。 */
.listen-panel { position: relative; flex: 1; min-height: 322px; border: 2px solid var(--ink); background-color: var(--paper-light); background-repeat: no-repeat; background-position: center; background-size: cover; overflow: hidden; }
.listen-panel::before { content: ''; position: absolute; inset: 0; background: rgba(255, 250, 240, .78); }
.listen-panel__body { position: absolute; inset: 0; z-index: 1; overflow: auto; padding: 22px 26px 26px; }
.listen-lyrics h3 { margin: 0 0 14px; font-family: var(--serif); font-size: 17px; font-weight: 900; }
.listen-lyrics__lines { display: grid; gap: 3px; width: 100%; }
.listen-lyrics__lines p { margin: 0; font-family: var(--serif); font-size: 17px; font-weight: 700; line-height: 1.7; }
.listen-lyrics__note { width: 100%; margin: 18px 0 0; padding-top: 10px; border-top: 2px dashed rgba(25, 25, 23, .35); font-size: 12px; color: var(--ink-soft); line-height: 1.6; }
.listen-intro__lead { margin: 0 0 16px; font-family: var(--serif); font-size: 16px; line-height: 1.9; }
.listen-intro__facts { display: grid; gap: 8px; margin: 0; }
.listen-intro__facts div { display: grid; grid-template-columns: 82px minmax(0, 1fr); gap: 10px; font-size: 14px; }
.listen-intro__facts dt { font-weight: 900; }
.listen-intro__facts dd { margin: 0; color: var(--ink-soft); }
.listen-background p { margin: 0; font-family: var(--serif); font-size: 16px; line-height: 1.9; }
.listen-panel__empty { font-size: 14px; color: var(--ink-soft); }

@media (max-width: 980px) {
  .listen-stage { grid-template-columns: minmax(0, 320px) minmax(0, 1fr); gap: 20px; }
  .listen-lower { grid-template-columns: 320px minmax(0, 1fr); }
  .listen-head__actions { gap: 6px; }
  .listen-square { width: 66px; }
  .listen-controls { gap: 12px; }
  .listen-volume { width: 76px; }
}
@media (max-width: 760px) {
  .listen-stage, .listen-lower { grid-template-columns: minmax(0, 1fr); }
  .listen-cover { max-width: 480px; }
  .listen-lower { gap: 18px; }
  .listen-panel { min-height: 260px; }
}
@media (max-width: 520px) {
  .listen-shell { width: min(calc(100% - 32px), 1040px); }
  .listen-head { flex-direction: column; gap: 12px; }
  .listen-head h1 { margin-top: 10px; font-size: 32px; }
  .listen-head__actions { width: 100%; }
  .listen-square { flex: 1; width: auto; }
  .listen-controls { flex-wrap: wrap; gap: 10px; }
  .listen-controls__rule { display: none; }
  .listen-volume { width: 90px; }
  .listen-tabs button { flex: 1; padding-inline: 8px; font-size: 14px; }
  .listen-panel__body { padding: 18px; }
}
</style>
