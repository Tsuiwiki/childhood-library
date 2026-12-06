<script setup lang="ts">
import { computed, onMounted } from 'vue'
import ClSongCard, { type SongCardItem } from '@/components/ClSongCard.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { useFavorites } from '@/composables/useFavorites'
import { songBySlug } from '@/research/songKnowledge'
import { sourceLabel, type ResearchVersion } from '@/research/samples'
import { publishedSongBySlug } from '@/research/readerSongs'

/**
 * 「我的收藏」。
 *
 * 收藏只记 slug，展示时从正式发布目录里现取：一首歌如果哪天不能播了，
 * 它会自动从这里消失，而不是留一张点不开的卡。
 */
const { favorites, isFavorite, toggleFavorite, clearFavorites, syncFavorites } = useFavorites()
const { playTrack, playPlaylist, selectedTrack } = useAudioPlayer()

onMounted(() => syncFavorites())

const songs = computed(() =>
  favorites.value
    .map((slug) => publishedSongBySlug(slug))
    .filter((song): song is NonNullable<typeof song> => Boolean(song)),
)

function trackFor(slug: string) {
  const song = songBySlug(slug)
  const version: ResearchVersion | undefined = song?.listening
  if (!song || !version) return null
  return {
    id: song.recording?.id ?? slug,
    title: song.title,
    source: `/audio/${version.file}`,
    kicker: `${sourceLabel(version)} · ${version.license}`,
    fileLabel: `${version.kind} · ${version.attribution}`,
    kind: 'sample' as const,
  }
}

function cardFor(song: NonNullable<ReturnType<typeof publishedSongBySlug>>): SongCardItem {
  return {
    slug: song.slug,
    title: song.title,
    cardNo: song.cardNo,
    coverUrl: song.cover ? `/${song.cover}` : undefined,
    coverAlt: song.coverAlt,
    lyricLine: song.lyricLine,
    era: song.era,
    region: song.region,
    artist: song.artist,
    duration: song.duration,
    audible: true,
    hasWords: song.hasWords,
    hasScore: song.hasScore,
  }
}

function playSong(slug: string): void {
  const track = trackFor(slug)
  if (track) playTrack(track)
}

function playAll(): void {
  const tracks = songs.value.map((song) => trackFor(song.slug)).filter((track): track is NonNullable<typeof track> => Boolean(track))
  if (tracks.length) playPlaylist(tracks)
}

function isPlaying(slug: string): boolean {
  const track = trackFor(slug)
  return Boolean(track && selectedTrack.value?.id === track.id && selectedTrack.value?.source === track.source)
}
</script>

<template>
  <div class="favorites-page">
    <section class="shell favorites-hero" aria-labelledby="favorites-title">
      <nav class="favorites-context" aria-label="音乐导航">
        <RouterLink to="/">← 童年音乐馆</RouterLink>
        <RouterLink to="/music/catalog">歌曲目录</RouterLink>
      </nav>
      <h1 id="favorites-title">我的收藏</h1>
      <p class="favorites-lead">
        你收藏的歌都在这里。刷新页面、关掉浏览器再打开，它们都还在。
      </p>
      <div v-if="songs.length" class="favorites-actions">
        <button type="button" class="favorites-play-all" @click="playAll">播放全部 ▶</button>
        <button type="button" class="favorites-clear" @click="clearFavorites">清空收藏</button>
      </div>
    </section>

    <section class="shell favorites-results" aria-label="收藏的歌曲">
      <div v-if="songs.length" class="favorites-grid">
        <ClSongCard
          v-for="song in songs"
          :key="song.slug"
          :song="cardFor(song)"
          :on-play="() => playSong(song.slug)"
          :playing="isPlaying(song.slug)"
          :favorited="isFavorite(song.slug)"
          :on-toggle-favorite="() => toggleFavorite(song.slug)"
        />
      </div>
      <div v-else class="favorites-empty" role="status">
        <h2>还没有收藏</h2>
        <p>去歌曲目录里找找喜欢的，点卡片上的 ♡ 就能收进来。</p>
        <RouterLink class="favorites-empty__link" to="/music/catalog">去歌曲目录 →</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.favorites-page { --page-width: 1240px; }
.favorites-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.favorites-hero { padding-block: 40px 30px; }
.favorites-context { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-bottom: 20px; font-size: 14px; font-weight: 900; }
.favorites-hero h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(40px, 6vw, 62px); line-height: 1.15; }
.favorites-lead { max-width: 780px; margin-bottom: 20px; font-size: 17px; line-height: 1.85; }
.favorites-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.favorites-play-all, .favorites-clear { min-height: 44px; padding: 8px 16px; border: 2px solid var(--ink); background: var(--yellow); font-size: 14px; font-weight: 800; cursor: pointer; }
.favorites-clear { background: var(--paper); }
.favorites-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 22px; }
.favorites-empty { padding: 40px 30px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--paper-light); text-align: center; }
.favorites-empty h2 { font-family: var(--serif); }
.favorites-empty__link { display: inline-block; margin-top: 14px; font-weight: 800; text-underline-offset: 4px; }
@media (max-width: 640px) {
  .favorites-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .favorites-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 16px; }
}
</style>
