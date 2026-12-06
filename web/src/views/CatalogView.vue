<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import ClSongRow from '@/components/ClSongRow.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { catalogDocumentTitle, catalogDocumentUrl, catalogLineUrl, catalogStats } from '@/research/catalog'
import { allSongs, songBySlug } from '@/research/songKnowledge'
import { sourceLabel } from '@/research/samples'
import { readerSongs } from '@/research/readerSongs'

const query = ref('')
const audibility = ref<'all' | 'audible' | 'silent'>('all')
const content = ref<'all' | 'words' | 'score'>('all')
const page = ref(1)
const PAGE_SIZE = 30

/**
 * 目录页按「读者」来组织，而不是按「我们采到了什么」来组织。
 *
 * 以前这里有三档内部状态（recording / source / bibliography），那是采集
 * 流程的分类。读者只问两件事：这首歌现在听不听得到？它有没有词、有没有谱。
 */
const audibilityFilters = [
  { value: 'all', label: '全部' },
  { value: 'audible', label: '能直接听' },
  { value: 'silent', label: '还在找录音' },
] as const

const contentFilters = [
  { value: 'all', label: '全部' },
  { value: 'words', label: '有词' },
  { value: 'score', label: '有谱' },
] as const

const filtered = computed(() => {
  const needle = query.value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN')
  return readerSongs.filter((song) => {
    if (audibility.value === 'audible' && !song.audible) return false
    if (audibility.value === 'silent' && song.audible) return false
    if (content.value === 'words' && !song.hasWords) return false
    if (content.value === 'score' && !song.hasScore) return false
    if (!needle) return true
    return [song.title, song.era, song.region, song.type, song.lyricLine]
      .filter(Boolean)
      .join(' ')
      .normalize('NFKC')
      .toLocaleLowerCase('zh-CN')
      .includes(needle)
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const firstIndex = computed(() => (page.value - 1) * PAGE_SIZE)
const pageItems = computed(() => filtered.value.slice(firstIndex.value, firstIndex.value + PAGE_SIZE))

const counts = computed(() => ({
  total: readerSongs.length,
  audible: readerSongs.filter((song) => song.audible).length,
  words: readerSongs.filter((song) => song.hasWords).length,
  score: readerSongs.filter((song) => song.hasScore).length,
}))

watch([query, audibility, content], () => { page.value = 1 })
watch(totalPages, (total) => { if (page.value > total) page.value = total })

onMounted(() => {
  const params = new URLSearchParams(window.location.search)
  query.value = params.get('q') ?? ''
})

function clearFilters(): void {
  query.value = ''
  audibility.value = 'all'
  content.value = 'all'
}

const { playTrack, selectedTrack } = useAudioPlayer()

/** 一首歌在站内能不能播，以及播的是哪一段。 */
function playbackFor(slug: string) {
  const song = songBySlug(slug)
  if (!song?.listening || !song.recording) return null
  return { song, version: song.listening }
}

function playSong(slug: string): void {
  const found = playbackFor(slug)
  if (!found) return
  const { song, version } = found
  playTrack({
    id: song.recording?.id ?? slug,
    title: song.title,
    source: `/audio/${version.file}`,
    kicker: `${sourceLabel(version)} · ${version.license}`,
    fileLabel: `${version.kind} · ${version.attribution}`,
    kind: 'sample',
  })
}

function isPlaying(slug: string): boolean {
  const found = playbackFor(slug)
  if (!found) return false
  return selectedTrack.value?.id === found.song.recording?.id
    && selectedTrack.value?.source === `/audio/${found.version.file}`
}

/** 这一首歌还有没有别的去处：原站链接、目录原文。 */
function exitsFor(slug: string) {
  const song = songBySlug(slug)
  if (!song) return { links: 0, catalogId: undefined }
  return { links: song.audioLinks.length, catalogId: song.catalogEntries[0]?.id }
}

const catalogEntryById = new Map(allSongs.flatMap((song) => song.catalogEntries.map((entry) => [entry.id, entry])))
</script>

<template>
  <div class="catalog-page">
    <section class="shell catalog-hero" aria-labelledby="catalog-title">
      <nav class="catalog-context" aria-label="音乐导航">
        <RouterLink to="/music">← 儿童音乐馆</RouterLink>
        <RouterLink to="/works">听歌</RouterLink>
        <RouterLink to="/music/map">歌曲星图</RouterLink>
      </nav>
      <h1 id="catalog-title">儿歌目录</h1>
      <p class="catalog-lead">
        这里的 <strong>{{ counts.total }}</strong> 首，都是给孩子唱的经典儿歌。
        有的现在就能听，有的还在找录音 —— 都留着，慢慢补。
      </p>
      <div class="catalog-numbers" aria-label="目录收录情况">
        <div><strong>{{ counts.total }}</strong><span>首歌</span></div>
        <div><strong>{{ counts.audible }}</strong><span>可以直接听</span></div>
        <div><strong>{{ counts.words }}</strong><span>有歌词</span></div>
        <div><strong>{{ counts.score }}</strong><span>有曲谱</span></div>
      </div>
      <details class="catalog-details">
        <summary>这份目录是怎么来的</summary>
        <p>
          公开目录《{{ catalogDocumentTitle }}》登记了 {{ catalogStats.total }} 首，
          按目录次序保留原始书名与卷次；另外 {{ counts.total - catalogStats.total }} 首
          来自我们自己的策展档案，不在公开目录里。第三卷的公开目录还没有拿到，
          所以这里只到两卷，不推测补齐。
        </p>
        <a :href="catalogDocumentUrl" target="_blank" rel="noopener noreferrer">在 GitHub 查看原始目录 ↗</a>
      </details>
    </section>

    <section class="shell catalog-filter" aria-labelledby="catalog-filter-title">
      <h2 id="catalog-filter-title" class="visually-hidden">搜索和筛选目录</h2>
      <label class="catalog-search">
        <span>搜歌名</span>
        <input v-model="query" type="search" placeholder="例如：小老鼠上灯台、送别" autocomplete="off">
      </label>
      <div class="catalog-filter-row">
        <div class="catalog-kinds" role="group" aria-label="按能不能听筛选">
          <button
            v-for="item in audibilityFilters"
            :key="item.value"
            type="button"
            :aria-pressed="audibility === item.value"
            @click="audibility = item.value"
          >{{ item.label }}</button>
        </div>
        <div class="catalog-kinds catalog-states" role="group" aria-label="按有没有词谱筛选">
          <button
            v-for="item in contentFilters"
            :key="item.value"
            type="button"
            :aria-pressed="content === item.value"
            @click="content = item.value"
          >{{ item.label }}</button>
        </div>
      </div>
      <p class="catalog-count" role="status" aria-live="polite">找到 {{ filtered.length }} 首；当前第 {{ page }} / {{ totalPages }} 页。</p>
    </section>

    <section class="shell catalog-results" aria-label="儿歌目录">
      <ul v-if="pageItems.length" class="catalog-list">
        <li v-for="(song, index) in pageItems" :key="song.slug" class="catalog-list__item">
          <ClSongRow
            :song="{ ...song, no: firstIndex + index + 1 }"
            :on-play="() => playSong(song.slug)"
            :playing="isPlaying(song.slug)"
          />
          <div v-if="exitsFor(song.slug).links || exitsFor(song.slug).catalogId" class="catalog-list__extra">
            <RouterLink
              v-if="exitsFor(song.slug).links"
              :to="{ path: '/music/sources', query: { q: song.title } }"
            >去原站找 →</RouterLink>
            <a
              v-if="exitsFor(song.slug).catalogId && catalogEntryById.get(exitsFor(song.slug).catalogId!)"
              class="catalog-source"
              :href="catalogLineUrl(catalogEntryById.get(exitsFor(song.slug).catalogId!)!)"
              target="_blank"
              rel="noopener noreferrer"
            >目录原文 ↗</a>
          </div>
        </li>
      </ul>
      <div v-else class="catalog-empty" role="status">
        <h2>没有匹配的作品</h2>
        <p>可以缩短关键词，或恢复全部筛选。</p>
        <button type="button" @click="clearFilters">清空搜索与筛选</button>
      </div>
    </section>

    <nav v-if="filtered.length > PAGE_SIZE" class="shell catalog-pagination" aria-label="目录分页">
      <button type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
      <button
        v-for="number in totalPages"
        :key="number"
        type="button"
        :aria-current="page === number ? 'page' : undefined"
        :aria-label="`第 ${number} 页`"
        @click="page = number"
      >{{ number }}</button>
      <button type="button" :disabled="page === totalPages" @click="page += 1">下一页</button>
    </nav>
  </div>
</template>

<style scoped>
.catalog-page { --page-width: 1240px; }
.catalog-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.catalog-hero { padding-block: 40px 30px; }
.catalog-context { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-bottom: 20px; font-size: 14px; font-weight: 900; }
.catalog-context a { text-underline-offset: 4px; }
.catalog-hero h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(40px, 6vw, 62px); line-height: 1.15; }
.catalog-lead { max-width: 780px; margin-bottom: 24px; font-size: 17px; line-height: 1.85; }
.catalog-numbers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 22px; }
.catalog-numbers div { display: flex; flex-direction: column; gap: 2px; padding: 14px 16px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--paper-light); }
.catalog-numbers strong { font-family: var(--serif); font-size: 30px; line-height: 1.2; }
.catalog-numbers span { font-size: 13px; font-weight: 800; color: var(--ink-soft); }
.catalog-details { max-width: 780px; padding: 0; border-left: 4px solid var(--blue); background: var(--paper-light); }
.catalog-details summary { padding: 10px 14px; font-size: 14px; font-weight: 900; cursor: pointer; }
.catalog-details p { margin: 0; padding: 0 14px 10px; font-size: 13px; line-height: 1.8; color: var(--ink-soft); }
.catalog-details a { display: inline-block; padding: 0 14px 12px; font-size: 13px; font-weight: 800; }
.catalog-filter { margin-bottom: 26px; padding: 20px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--paper-light); }
.catalog-search { display: grid; gap: 7px; font-weight: 900; }
.catalog-search input { width: 100%; min-height: 52px; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 0; background: #fff; color: var(--ink); font: inherit; }
.catalog-filter-row { display: flex; flex-wrap: wrap; gap: 12px 24px; margin-top: 16px; }
.catalog-kinds { display: flex; flex-wrap: wrap; gap: 10px; }
.catalog-kinds button, .catalog-pagination button, .catalog-empty button { min-height: 44px; padding: 8px 13px; border: 2px solid var(--ink); border-radius: 0; background: var(--paper); font-size: 14px; font-weight: 800; }
.catalog-kinds button[aria-pressed="true"], .catalog-pagination button[aria-current="page"] { background: var(--blue); color: var(--paper-light); }
.catalog-states button { font-size: 13px; }
.catalog-count { margin: 14px 0 0; font-weight: 800; }

/* 目录就是一张歌单：一行一首，不做成卡片墙 */
.catalog-list { margin: 0; padding: 0; list-style: none; }
.catalog-list__item { position: relative; }
.catalog-list__extra {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  padding: 0 4px 12px 3.4rem;
  font-size: 12px;
  font-weight: 800;
}
.catalog-list__extra a { min-height: 30px; display: inline-flex; align-items: center; text-underline-offset: 3px; }
.catalog-source { color: var(--ink-soft); }
.catalog-empty { padding: 30px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--yellow); text-align: center; }
.catalog-empty h2 { font-family: var(--serif); }
.catalog-pagination { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; padding-block: 30px 44px; }
.catalog-pagination button:disabled { cursor: not-allowed; opacity: .55; }
@media (max-width: 640px) {
  .catalog-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .catalog-hero { padding-block: 30px 22px; }
  .catalog-numbers { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .catalog-list__extra { padding-left: 3.4rem; }
}
</style>
