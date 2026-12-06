<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ClSongCard, { type SongCardItem } from '@/components/ClSongCard.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { useFavorites } from '@/composables/useFavorites'
import { publishedSongs, type PublishedSong } from '@/research/readerSongs'
import { getSpecialty, isSpecialtyId, specialtyDefinitions } from '@/research/specialties'
import { readerEra, readerTrack } from './readerViewModel'

const route = useRoute()
const { playTrack, selectedTrack } = useAudioPlayer()
const { isFavorite, toggleFavorite } = useFavorites()

const specialty = computed(() => {
  const id = String(route.params.id ?? '')
  return isSpecialtyId(id) ? getSpecialty(id) : undefined
})
const songs = computed(() => specialty.value
  ? publishedSongs.filter((song) => song.specialtyGroups.includes(specialty.value!.id))
  : [])

/** 横向导航也只去有歌可听的主题，不把读者带进空合集。 */
const availableSpecialties = computed(() =>
  specialtyDefinitions.filter((item) => publishedSongs.some((song) => song.specialtyGroups.includes(item.id))),
)
const currentIndex = computed(() => specialty.value
  ? availableSpecialties.value.findIndex((item) => item.id === specialty.value?.id)
  : -1)
const previous = computed(() => currentIndex.value >= 0
  ? availableSpecialties.value[(currentIndex.value + availableSpecialties.value.length - 1) % availableSpecialties.value.length]
  : undefined)
const next = computed(() => currentIndex.value >= 0
  ? availableSpecialties.value[(currentIndex.value + 1) % availableSpecialties.value.length]
  : undefined)

function cardFor(song: PublishedSong): SongCardItem {
  return {
    slug: song.slug,
    title: song.title,
    cardNo: song.cardNo,
    coverUrl: song.cover ? `/${song.cover}` : undefined,
    coverAlt: song.coverAlt ?? `《${song.title}》原创封面`,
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

function isPlaying(slug: string): boolean {
  const track = readerTrack(slug)
  return Boolean(track && selectedTrack.value?.id === track.id && selectedTrack.value?.source === track.source)
}
</script>

<template>
  <div v-if="specialty" class="specialty-page" :style="{ '--accent': `var(--${specialty.tone})` }">
    <nav class="shell crumb" aria-label="面包屑导航">
      <RouterLink to="/music">儿童音乐馆</RouterLink><span class="sep">/</span><span>{{ specialty.name }}</span>
    </nav>

    <section class="shell hero" aria-labelledby="page-title">
      <div class="hero-head">
        <span class="hero-num">{{ specialty.no }}</span>
        <div><h1 id="page-title">{{ specialty.name }}</h1><p class="hero-sub">{{ specialty.name }} · MUSIC SPECIALTY</p></div>
      </div>
      <p class="hero-desc">{{ specialty.description }}</p>
      <div class="hero-scope"><b>内容范围：</b>{{ specialty.scope }}</div>
      <div v-if="songs.length" class="hero-actions">
        <RouterLink class="button button-primary" :to="{ path: '/works', query: { topic: specialty.id } }">连续听这个主题 {{ songs.length }} 首 <span aria-hidden="true">→</span></RouterLink>
      </div>
    </section>

    <section class="shell works" aria-labelledby="works-title">
      <div class="works-head"><h2 id="works-title">现在能听</h2><span class="count">{{ songs.length }} 首</span></div>
      <div v-if="songs.length" class="works-grid">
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
      <div v-else class="empty">
        <h3>这个主题还没有能听的歌</h3>
        <p>先看看其他主题，或回到完整目录挑一首。</p>
        <RouterLink class="button button-primary" to="/music/catalog">翻完整目录</RouterLink>
      </div>
    </section>

    <nav class="shell lib-peers" aria-label="音乐主题横向导航">
      <div class="lib-peers-inner">
        <strong>音乐馆 · {{ availableSpecialties.length }} 个可听主题</strong>
        <div class="lib-peer-list">
          <RouterLink v-for="item in availableSpecialties" :key="item.id" :to="`/music/specialties/${item.id}`" :aria-current="item.id === specialty.id ? 'page' : undefined">{{ item.no }} {{ item.name }}</RouterLink>
        </div>
        <div class="lib-peers-ends">
          <RouterLink v-if="previous" :to="`/music/specialties/${previous.id}`">← 上一主题：{{ previous.no }} {{ previous.name }}</RouterLink>
          <span class="spacer"></span>
          <RouterLink v-if="next" :to="`/music/specialties/${next.id}`">下一主题：{{ next.no }} {{ next.name }} →</RouterLink>
        </div>
      </div>
    </nav>

    <div class="shell back-band"><RouterLink class="button" to="/music">← 回到音乐馆</RouterLink></div>
  </div>
  <section v-else class="shell missing" aria-labelledby="missing-title">
    <h1 id="missing-title">没有找到这个音乐主题</h1>
    <p>主题地址可能不正确，请返回音乐馆重新选择。</p>
    <RouterLink class="button button-primary" to="/music">返回音乐馆</RouterLink>
  </section>
</template>

<style scoped>
.specialty-page { --accent: var(--red); }
.crumb { padding: 20px 0 0; }
.crumb a { text-decoration: none; font-weight: 700; font-size: 14px; }
.crumb a:hover { text-decoration: underline; }
.sep { margin: 0 8px; color: var(--ink-soft); }
.hero { padding-block: 30px 24px; }
.hero-head { display: flex; align-items: flex-end; gap: 20px; flex-wrap: wrap; }
.hero-num { font-family: var(--serif); font-size: 72px; font-weight: 900; line-height: 1; color: var(--accent); }
h1 { font-family: var(--serif); font-size: clamp(34px, 4vw, 48px); font-weight: 900; letter-spacing: -.02em; margin: 0; }
.hero-sub { margin: 6px 0 0; font-size: 15px; color: var(--ink-soft); letter-spacing: .06em; }
.hero-desc { max-width: 760px; margin-top: 18px; font-size: 17px; line-height: 1.9; }
.hero-scope { margin-top: 16px; padding: 14px 18px; border: 2px solid var(--ink); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型专题说明硬阴影。 */ font-size: 14px; line-height: 1.8; }
.hero-scope b { color: var(--accent); }
.hero-actions { margin-top: 18px; display: flex; flex-wrap: wrap; gap: 12px; }
.works { padding-block: 12px 48px; }
.works-head { display: flex; align-items: baseline; gap: 14px; margin-bottom: 20px; }
.works-head h2 { font-family: var(--serif); font-size: 26px; font-weight: 900; margin: 0; }
.count { font-weight: 800; color: var(--accent); }
.works-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; align-items: stretch; }
.empty { padding: 40px; border: var(--line); background: var(--paper-light); text-align: center; }
.empty h3 { font-family: var(--serif); }
.empty p { margin: 0 0 18px; font-size: 15px; color: var(--ink-soft); }
.lib-peers { padding-block: 6px 26px; }
.lib-peers-inner { border: var(--line); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型专题说明硬阴影。 */ padding: 16px 18px; }
.lib-peers-inner > strong { display: block; font-size: 13px; margin-bottom: 10px; }
.lib-peer-list { display: flex; flex-wrap: wrap; gap: 8px; }
.lib-peer-list a { padding: 5px 10px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 12px; font-weight: 800; text-decoration: none; }
.lib-peer-list a:hover, .lib-peer-list a[aria-current='page'] { background: var(--yellow); }
.lib-peers-ends { display: flex; justify-content: space-between; gap: 12px; margin-top: 14px; font-size: 13px; font-weight: 800; }
.lib-peers-ends a { text-decoration: none; border-bottom: 2px solid var(--ink); }
.spacer { flex: 1; }
.back-band { padding-block: 12px 56px; }
.back-band .button { background: var(--accent); }
.missing { padding-block: 80px; }
.missing h1 { margin-bottom: 18px; }
@media (max-width: 900px) { .works-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 640px) { .works-grid { grid-template-columns: 1fr; } .hero-num { font-size: 56px; } .lib-peers-ends { flex-direction: column; } .spacer { display: none; } }
</style>
