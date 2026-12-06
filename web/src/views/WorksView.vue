<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import ClSongCard, { type SongCardItem } from '@/components/ClSongCard.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { useFavorites } from '@/composables/useFavorites'
import { publishedSongs, type PublishedSong } from '@/research/readerSongs'
import { getSpecialty, isSpecialtyId, type SpecialtyId } from '@/research/specialties'
import {
  listeningVersions,
  researchSamples,
  type ResearchSample,
} from '@/research/samples'
import { songBySlug } from '@/research/songKnowledge'
import { readerEra, readerTrack } from './readerViewModel'

/**
 * 听歌页只从正式发布层取歌。录音表在这里只负责提供播放文件与稳定曲序，
 * 不再决定哪些歌能出现在读者面前。歌曲详情与版本切换都在歌曲页完成。
 *
 * 顺序仍跟录音表走：连播曲序与既有深链保持稳定，不会因为换了读者层
 * 的排序而让同一份播放列表突然变序。
 */
interface PlayableEntry {
  song: PublishedSong
  sample: ResearchSample
}

const playable = computed<PlayableEntry[]>(() => {
  const bySlug = new Map(publishedSongs.map((song) => [song.slug, song]))
  const seen = new Set<string>()
  const list: PlayableEntry[] = []
  for (const sample of researchSamples) {
    if (listeningVersions(sample).length === 0) continue
    const owner = songBySlug(sample.id)
    if (!owner) continue
    const song = bySlug.get(owner.slug)
    if (!song || seen.has(song.slug)) continue
    seen.add(song.slug)
    list.push({ song, sample })
  }
  return list
})

const { playTrack, playPlaylist, selectedTrack } = useAudioPlayer()
const { isFavorite, toggleFavorite } = useFavorites()
const query = ref('')
const topicId = ref<SpecialtyId | null>(null)
const page = ref(1)
const PAGE_SIZE = 9

const activeTopic = computed(() => (topicId.value ? getSpecialty(topicId.value) : undefined))

const filtered = computed(() => {
  const needle = query.value.normalize('NFKC').trim().toLocaleLowerCase()
  return playable.value.filter((entry) => {
    if (topicId.value && !entry.song.specialtyGroups.includes(topicId.value)) return false
    if (!needle) return true
    return [
      entry.song.title,
      entry.song.slug,
      entry.sample.id,
      entry.song.artist,
      entry.song.region,
      entry.song.type,
      entry.song.lyricLine,
    ]
      .filter(Boolean)
      .join(' ')
      .normalize('NFKC')
      .toLocaleLowerCase()
      .includes(needle)
  })
})
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const pageItems = computed(() => filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([query, topicId], () => { page.value = 1 })
watch(totalPages, (total) => { if (page.value > total) page.value = total })

onMounted(() => {
  const params = new URLSearchParams(window.location.search)
  const requestedTopic = params.get('topic')
  if (requestedTopic && isSpecialtyId(requestedTopic)) topicId.value = requestedTopic
})

function clearFilters(): void {
  query.value = ''
  topicId.value = null
}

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

function playFilteredSongs(): void {
  const tracks = filtered.value
    .map((entry) => readerTrack(entry.song.slug))
    .filter((track): track is NonNullable<typeof track> => Boolean(track))
  if (tracks.length) playPlaylist(tracks)
}

function isPlaying(slug: string): boolean {
  const track = readerTrack(slug)
  return Boolean(track && selectedTrack.value?.id === track.id && selectedTrack.value?.source === track.source)
}

</script>

<template>
  <section class="shell works-page">
    <header class="works-header">
      <nav class="works-context" aria-label="音乐导航">
        <RouterLink to="/music">← 儿童音乐馆</RouterLink>
        <RouterLink to="/music/catalog">完整目录</RouterLink>
        <RouterLink to="/favorites">我的收藏</RouterLink>
      </nav>
      <div v-if="activeTopic" class="topic-context" aria-label="当前专题筛选">
        <span>正在看合集</span>
        <strong>{{ activeTopic.name }}</strong>
        <RouterLink :to="`/music/specialties/${activeTopic.id}`">回到合集介绍</RouterLink>
        <button type="button" @click="topicId = null">看全部能听的歌</button>
      </div>
      <h1>{{ activeTopic ? `${activeTopic.name} · 现在能听` : '现在能听的歌' }}</h1>
      <p>这 {{ playable.length }} 首现在就能听。点封面进歌曲页看词、谱与来历；点「试听」直接放，也可以把筛选结果收成一份连续播放的歌单。</p>
    </header>

    <section class="filter-card" aria-labelledby="filter-title">
      <h2 id="filter-title" class="visually-hidden">搜索和筛选</h2>
      <label class="search-field">
        <span>搜索歌名、演唱者、题材或地区</span>
        <input v-model="query" type="search" placeholder="例如：小燕子、摇篮曲、闽南" autocomplete="off">
      </label>
      <div class="playlist-launch">
        <button
          class="detail-button playlist-start"
          type="button"
          data-playlist-start
          :disabled="!filtered.length"
          @click="playFilteredSongs"
        >循环播放当前 {{ filtered.length }} 首</button>
        <p>包含全部筛选结果和后续分页；启动后保留这份播放列表。</p>
      </div>
      <p class="results-status" role="status" aria-live="polite">
        找到 {{ filtered.length }} 首；当前显示第 {{ page }} / {{ totalPages }} 页。
      </p>
    </section>

    <div v-if="pageItems.length" class="works-grid" aria-label="现在能听的歌">
      <ClSongCard
        v-for="entry in pageItems"
        :key="entry.song.slug"
        :song="cardFor(entry.song)"
        :on-play="() => playSong(entry.song.slug)"
        :playing="isPlaying(entry.song.slug)"
        :favorited="isFavorite(entry.song.slug)"
        :on-toggle-favorite="() => toggleFavorite(entry.song.slug)"
      />
    </div>

    <div v-else class="no-results" role="status">
      <h2>没有匹配的歌</h2>
      <p>可以缩短关键词，或换个合集看看。</p>
      <button class="detail-button" type="button" @click="clearFilters">清空搜索与筛选</button>
    </div>

    <nav v-if="filtered.length > PAGE_SIZE" class="pagination" aria-label="听歌列表分页">
      <button class="detail-button" type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
      <button
        v-for="number in totalPages"
        :key="number"
        class="detail-button page-button"
        type="button"
        :aria-current="page === number ? 'page' : undefined"
        :aria-label="`第 ${number} 页`"
        @click="page = number"
      >{{ number }}</button>
      <button class="detail-button" type="button" :disabled="page === totalPages" @click="page += 1">下一页</button>
    </nav>
  </section>
</template>

<style scoped>
/* 卡片样式收在 ClSongCard.vue 一处，首页、听歌页与专题页共用。 */
.works-page { padding-block: 42px 64px; }
.works-header { max-width: 850px; margin-bottom: 30px; }
.works-context { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-bottom: 18px; font-size: 14px; font-weight: 900; }
.works-context a { text-underline-offset: 4px; }
.topic-context { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-bottom: 18px; padding: 12px 14px; border: var(--line); background: var(--yellow); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型筛选提示硬阴影。 */ }
.topic-context strong { font-family: var(--serif); font-size: 20px; }
.topic-context a { font-weight: 900; text-underline-offset: 4px; }
.topic-context button { min-height: 44px; margin-left: auto; padding: 7px 11px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 13px; font-weight: 900; }
.works-header h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(38px, 5vw, 58px); font-weight: 900; line-height: 1.2; }
.works-header p { margin-bottom: 12px; font-size: 17px; line-height: 1.85; }
.works-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
.detail-button { min-height: 44px; flex: 0 0 auto; padding: 8px 12px; border: 2px solid var(--ink); border-radius: 0; background: var(--paper-light); box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 保留原型按钮硬阴影。 */ font-size: 14px; font-weight: 900; }
.filter-card { margin-bottom: 30px; padding: 20px; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 保留原型筛选卡硬阴影。 */ }
.search-field { display: grid; gap: 7px; font-weight: 900; }
.search-field input { width: 100%; min-height: 52px; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 0; background: #fff; color: var(--ink); font: inherit; }
.playlist-launch { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 16px; }
.playlist-launch p { margin: 0; font-size: 13px; font-weight: 700; }
.playlist-start { background: var(--yellow); }
.results-status { margin: 14px 0 0; font-weight: 800; }
.no-results { padding: 30px 22px; border: var(--line); background: var(--yellow); text-align: center; }
.no-results h2 { font-family: var(--serif); font-size: 28px; }
.pagination { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; margin-top: 30px; }
.page-button[aria-current="page"] { background: var(--yellow); }
.detail-button:disabled { cursor: not-allowed; opacity: .55; }
.detail-button:focus-visible, .topic-context button:focus-visible, .search-field input:focus-visible { outline: var(--focus-ring); outline-offset: 3px; }

@media (max-width: 1100px) {
  .works-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .works-grid { grid-template-columns: 1fr; gap: 20px; }
  .detail-button { width: 100%; }
}
</style>
