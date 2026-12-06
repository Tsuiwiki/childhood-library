<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ClSongCard, { type SongCardItem } from '@/components/ClSongCard.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { useFavorites } from '@/composables/useFavorites'
import { publishedCategories, publishedSongs } from '@/research/readerSongs'
import { readerEra, readerTrack } from './readerViewModel'

const query = ref('')
const category = ref('all')

/**
 * 音乐馆目录只放**现在真的能播**的歌。
 *
 * 这里不是采集目录，也不显示「还在找录音」。一首歌只有名字、只有
 * 书目条目，或者只有第三方的播放链接，都不出现在这一页。
 */
const currentCategory = computed(() => publishedCategories.find((item) => item.id === category.value) ?? publishedCategories[0]!)

const filtered = computed(() => {
  const needle = query.value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN')
  const songs = currentCategory.value.songs
  if (!needle) return songs
  return songs.filter((song) =>
    [song.title, song.artist, song.credits, song.lyricLine, song.era]
      .filter(Boolean)
      .join(' ')
      .normalize('NFKC')
      .toLocaleLowerCase('zh-CN')
      .includes(needle),
  )
})

const counts = computed(() => ({
  total: publishedSongs.length,
}))

onMounted(() => {
  const params = new URLSearchParams(window.location.search)
  query.value = params.get('q') ?? ''
})

function clearFilters(): void {
  query.value = ''
  category.value = 'all'
}

const { playTrack, playPlaylist, selectedTrack } = useAudioPlayer()
const { isFavorite, toggleFavorite } = useFavorites()

function cardFor(song: (typeof publishedSongs)[number]): SongCardItem {
  return {
    slug: song.slug,
    title: song.title,
    cardNo: song.cardNo,
    coverUrl: song.cover ? `/${song.cover}` : undefined,
    coverAlt: song.coverAlt,
    lyricLine: song.lyricLine,
    era: readerEra(song.era),
    region: song.region,
    artist: song.artist,
    duration: song.duration,
    audible: true,
    hasWords: song.hasWords,
    hasScore: song.hasScore,
  }
}

function playSong(slug: string): void {
  const track = readerTrack(slug)
  if (track) playTrack(track)
}

function playAll(): void {
  const tracks = filtered.value.map((song) => readerTrack(song.slug)).filter((track): track is NonNullable<typeof track> => Boolean(track))
  if (tracks.length) playPlaylist(tracks)
}

function isPlaying(slug: string): boolean {
  const track = readerTrack(slug)
  return Boolean(track && selectedTrack.value?.id === track.id && selectedTrack.value?.source === track.source)
}
</script>

<template>
  <div class="catalog-page">
    <section class="shell catalog-hero" aria-labelledby="catalog-title">
      <nav class="catalog-context" aria-label="音乐导航">
        <RouterLink to="/">← 童年音乐馆</RouterLink>
        <RouterLink to="/favorites">我的收藏</RouterLink>
      </nav>
      <h1 id="catalog-title">歌曲目录</h1>
      <p class="catalog-lead">
        这里的每一首，现在都能听。{{ counts.total }} 首经典儿歌，慢慢听。
      </p>
    </section>

    <section class="shell catalog-filter" aria-labelledby="catalog-filter-title">
      <h2 id="catalog-filter-title" class="visually-hidden">搜索和筛选歌曲</h2>
      <label class="catalog-search">
        <span>搜歌</span>
        <input v-model="query" type="search" placeholder="歌名、演唱者、作词或作曲" autocomplete="off">
      </label>
      <div class="catalog-filter-row">
        <div class="catalog-kinds" role="group" aria-label="按分类浏览">
          <button
            v-for="item in publishedCategories"
            :key="item.id"
            type="button"
            :aria-pressed="category === item.id"
            @click="category = item.id"
          >{{ item.name }} {{ item.songs.length }}</button>
        </div>
        <button type="button" class="catalog-play-all" :disabled="!filtered.length" @click="playAll">
          播放全部 ▶
        </button>
      </div>
      <p class="catalog-count" role="status" aria-live="polite">找到 {{ filtered.length }} 首</p>
    </section>

    <section class="shell catalog-results" aria-label="歌曲目录">
      <div v-if="filtered.length" class="catalog-grid">
        <ClSongCard
          v-for="song in filtered"
          :key="song.slug"
          :song="cardFor(song)"
          :on-play="() => playSong(song.slug)"
          :playing="isPlaying(song.slug)"
          :favorited="isFavorite(song.slug)"
          :on-toggle-favorite="() => toggleFavorite(song.slug)"
        />
      </div>
      <div v-else class="catalog-empty" role="status">
        <h2>没有找到这首歌</h2>
        <p>可以换个关键词，或者看看全部歌曲。</p>
        <button type="button" @click="clearFilters">清空搜索与筛选</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-page { --page-width: 1170px; }
.catalog-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.catalog-hero { padding-block: 40px 30px; }
.catalog-context { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-bottom: 20px; font-size: 14px; font-weight: 900; }
.catalog-context a { text-underline-offset: 4px; }
.catalog-hero h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(40px, 6vw, 62px); line-height: 1.15; }
.catalog-lead { max-width: 780px; margin-bottom: 24px; font-size: 17px; line-height: 1.85; }
.catalog-filter { margin-bottom: 26px; padding: 20px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--paper-light); }
.catalog-search { display: grid; gap: 7px; font-weight: 900; }
.catalog-search input { width: 100%; min-height: 52px; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 0; background: #fff; color: var(--ink); font: inherit; }
.catalog-filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; margin-top: 16px; }
.catalog-kinds { display: flex; flex-wrap: wrap; gap: 10px; }
.catalog-kinds button, .catalog-play-all, .catalog-empty button { min-height: 44px; padding: 8px 13px; border: 2px solid var(--ink); border-radius: 0; background: var(--paper); font-size: 14px; font-weight: 800; cursor: pointer; }
.catalog-kinds button[aria-pressed="true"] { background: var(--blue); color: var(--paper-light); }
.catalog-play-all { margin-left: auto; background: var(--yellow); }
.catalog-play-all:disabled { opacity: .5; cursor: not-allowed; }
.catalog-count { margin: 14px 0 0; font-weight: 800; }

/* 卡片墙：按重绘稿的四列目录盒排布，一首一张，封面是主角 */
.catalog-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 22px;
}
.catalog-empty { padding: 30px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--yellow); text-align: center; }
.catalog-empty h2 { font-family: var(--serif); }
@media (max-width: 1100px) {
  .catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .catalog-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .catalog-hero { padding-block: 30px 22px; }
  .catalog-grid { grid-template-columns: 1fr; gap: 16px; }
  .catalog-play-all { margin-left: 0; }
}
</style>
