<script setup lang="ts">
import { computed, ref } from 'vue'
import { catalogAvailability, catalogEntries, catalogVolumeInfo } from '@/research/catalog'
import { hallRecords, type ResearchHall } from '@/research/library'
import { listeningSamples, researchSamples } from '@/research/samples'
import { hasResearchAudio, specialtyCatalog, workSpecialties } from '@/research/specialties'

type ResultKind = 'music' | 'catalog' | ResearchHall
type FilterKind = 'all' | 'music' | 'story' | 'poetry'

interface LibraryResult {
  id: string
  kind: ResultKind
  title: string
  meta: string
  description: string
  to: string
  action: string
  search: string
}

const query = ref('')
const kind = ref<FilterKind>('all')

/**
 * The reader-facing categories. The 219-entry old-song catalogue belongs to
 * the songs, so it is filed under 儿歌 rather than given a research name of
 * its own.
 */
const filters = [
  { value: 'all', label: '全部' },
  { value: 'music', label: '儿歌' },
  { value: 'story', label: '故事' },
  { value: 'poetry', label: '古诗词' },
] as const

/**
 * An attribution is only worth showing when it names a person or a
 * tradition; "口传 / 典籍，原典出处待核验" is an editorial note, not a byline.
 */
const RESEARCH_ATTRIBUTION = /待核验|待创作者投稿|待逐条核验|待版本核验|版本 \/ 资产层|选题方向|口传|线索/

function attribution(contributor: string): string {
  const value = contributor.trim()
  if (!value || RESEARCH_ATTRIBUTION.test(value)) return ''
  return value
}

const hallCards = [
  {
    id: 'music',
    title: '儿童音乐馆',
    to: '/music',
    count: `${specialtyCatalog.length} 首儿歌`,
    note: `${listeningSamples(researchSamples).length} 首现在就能听 · 另有 ${catalogEntries.length} 首老歌在目录里`,
    tone: 'music',
  },
  {
    id: 'story',
    title: '儿童故事馆',
    to: '/story',
    count: `${hallRecords('story').length} 个故事`,
    note: '原文还在找 —— 先看看我们在收哪些',
    tone: 'story',
  },
  {
    id: 'poetry',
    title: '古诗词馆',
    to: '/poetry',
    count: `${hallRecords('poetry').length} 首古诗`,
    note: '原文还在找 —— 先看看我们在收哪些',
    tone: 'poetry',
  },
] as const

const allResults = computed<LibraryResult[]>(() => [
  ...specialtyCatalog.map((work): LibraryResult => {
    const specialties = workSpecialties(work.id)
    const audible = hasResearchAudio(work.id)
    return {
      id: work.id,
      kind: 'music',
      title: work.title,
      meta: `${work.id} · ${specialties.map((item) => item.name).join(' / ')}`,
      description: `${work.type} · ${work.region}`,
      to: audible ? `/works?work=${work.id}` : `/music/specialties/${specialties[0]?.id ?? 'childhood'}`,
      action: audible ? '听这首' : '去这个主题看看',
      search: [work.id, work.title, work.type, work.region, ...specialties.map((item) => item.name)].join(' '),
    }
  }),
  ...catalogEntries.map((entry): LibraryResult => {
    const availability = catalogAvailability(entry)
    const volume = catalogVolumeInfo[entry.volume]
    return {
      id: entry.id,
      kind: 'catalog',
      title: entry.title,
      meta: `${volume.label} · ${volume.era} 年的歌`,
      description: availability === 'recording'
        ? '现在就能听。'
        : availability === 'source'
          ? '可以跳到原站去听。'
          : '暂时还没有录音。',
      to: `/music/catalog?q=${encodeURIComponent(entry.title)}`,
      action: '在老歌目录里看',
      search: [entry.id, entry.title, volume.label, volume.era, '老歌', '童谣目录'].join(' '),
    }
  }),
  ...(['story', 'poetry'] as const).flatMap((hall) => hallRecords(hall).map((record): LibraryResult => {
    const byline = attribution(record.contributor)
    return {
      id: record.id,
      kind: hall,
      title: record.title,
      meta: `${byline ? `${byline} · ` : ''}${record.groupName}`,
      description: '正在收集原文，找到原版就讲给你听。',
      to: `/${hall}?q=${encodeURIComponent(record.title)}`,
      action: '看看这个故事',
      search: [record.id, record.title, record.groupName, byline, record.origin].join(' '),
    }
  })),
])

const normalizedQuery = computed(() => query.value.trim().normalize('NFKC').toLocaleLowerCase('zh-CN'))

function matchesFilter(result: LibraryResult, filter: FilterKind): boolean {
  if (filter === 'all') return true
  if (filter === 'music') return result.kind === 'music' || result.kind === 'catalog'
  return result.kind === filter
}

const filteredResults = computed(() => allResults.value.filter((result) => {
  const inKind = matchesFilter(result, kind.value)
  return inKind && (!normalizedQuery.value || result.search.normalize('NFKC').toLocaleLowerCase('zh-CN').includes(normalizedQuery.value))
}))
const browsing = computed(() => Boolean(normalizedQuery.value || kind.value !== 'all'))
const visibleResults = computed(() => filteredResults.value.slice(0, 30))
const kindNames: Record<ResultKind, string> = { music: '儿歌', catalog: '老歌', story: '故事', poetry: '古诗词' }

function searchFor(value: string): void {
  kind.value = 'all'
  query.value = value
}

function reset(): void {
  query.value = ''
  kind.value = 'all'
}
</script>

<template>
  <div class="library-index">
    <section class="shell hero" aria-labelledby="page-title">
      <p class="hero-label">童年书房 · 找歌</p>
      <h1 id="page-title">想听哪一首歌？<br>想找哪一个故事？</h1>
      <p class="hero-desc">
        这里有 {{ specialtyCatalog.length }} 首儿歌、{{ catalogEntries.length }} 首老歌的目录，还有
        {{ hallRecords('story').length }} 个故事和 {{ hallRecords('poetry').length }} 首古诗正在收集原文。
        能播的现在就能播；还差原文的，我们先把在找的名单给你看。
      </p>
      <div class="hero-actions">
        <a class="button button-primary" href="#search">开始找 <span aria-hidden="true">↓</span></a>
        <RouterLink class="button" to="/music">先去儿歌馆</RouterLink>
      </div>
    </section>

    <section class="shell halls" aria-labelledby="halls-title">
      <div class="section-heading"><h2 id="halls-title">三个馆子</h2><p>按内容进去看看，或者直接在下面搜。</p></div>
      <div class="hall-grid">
        <RouterLink v-for="hall in hallCards" :key="hall.id" class="hall-card" :class="`is-${hall.tone}`" :to="hall.to">
          <h3>{{ hall.title }}</h3><strong>{{ hall.count }}</strong><p>{{ hall.note }}</p><span>进去看看 →</span>
        </RouterLink>
      </div>
    </section>

    <section class="shell search-section" id="search" aria-labelledby="search-title">
      <div class="search-box">
        <h2 id="search-title">找一找</h2>
        <label for="library-query">歌名、故事名、诗人或编号</label>
        <div class="search-line">
          <input id="library-query" v-model="query" type="search" placeholder="例如：小燕子、两只老虎、咏鹅" autocomplete="off">
          <button v-if="browsing" class="button" type="button" @click="reset">清除</button>
        </div>
        <div class="filters" role="group" aria-label="按内容筛选">
          <button v-for="filter in filters" :key="filter.value" type="button" :aria-pressed="kind === filter.value" @click="kind = filter.value">{{ filter.label }}</button>
        </div>
        <div v-if="!browsing" class="quick-search"><span>试着找：</span><button type="button" @click="searchFor('小燕子')">小燕子</button><button type="button" @click="searchFor('两只老虎')">两只老虎</button><button type="button" @click="searchFor('咏鹅')">咏鹅</button></div>
      </div>

      <div v-if="browsing" class="results" aria-live="polite">
        <div class="results-head"><h3>找到 {{ filteredResults.length }} 条{{ filteredResults.length > 30 ? '，当前显示前 30 条；请继续缩小范围' : '' }}</h3></div>
        <div v-if="visibleResults.length" class="result-list">
          <article v-for="result in visibleResults" :key="`${result.kind}-${result.id}`" class="result-card" :class="`is-${result.kind}`">
            <div class="result-copy"><span class="result-kind">{{ kindNames[result.kind] }}</span><h4>{{ result.title }}</h4><p class="result-meta">{{ result.meta }}</p><p>{{ result.description }}</p></div>
            <RouterLink :to="result.to">{{ result.action }} →</RouterLink>
          </article>
        </div>
        <div v-else class="empty"><h3>没找到</h3><p>换一个歌名、诗名或编号试试，或者回到全部重新找。</p><button class="button button-primary" type="button" @click="reset">重新浏览</button></div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.hero { padding-block: 60px 44px; }
.hero-label { color: var(--red); font-size: 15px; font-weight: 900; }
.hero h1 { max-width: 900px; margin: 10px 0 20px; font-family: var(--serif); font-size: clamp(40px, 5.4vw, 68px); line-height: 1.16; letter-spacing: -.04em; }
.hero-desc { max-width: 780px; font-size: 18px; line-height: 1.9; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 26px; }
.section-heading { margin-bottom: 24px; }
.section-heading h2, .search-box h2 { font-family: var(--serif); font-size: clamp(28px, 4vw, 38px); margin-bottom: 8px; }
.section-heading p { color: var(--ink-soft); }
.halls { padding-block: 16px 40px; }
.hall-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.hall-card { display: flex; flex-direction: column; min-height: 230px; padding: 24px; border: var(--line); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 保留原型场馆卡硬阴影。 */ text-decoration: none; transition: translate .15s ease; }
.hall-card:hover { translate: -2px -2px; }
.hall-card.is-music { background: #fdf1c9; }
.hall-card.is-story { background: #fbe3dd; }
.hall-card.is-poetry { background: #e2ebd7; }
.hall-card h3 { font-family: var(--serif); font-size: 27px; }
.hall-card strong { margin-block: 12px 5px; font-size: 20px; }
.hall-card p { color: var(--ink-soft); }
.hall-card > span { margin-top: auto; font-weight: 900; }
.search-section { padding-block: 24px 56px; scroll-margin-top: 100px; }
.search-box { padding: 26px; border: var(--line); background: var(--yellow); box-shadow: var(--shadow); /* taste-skill-ignore: 保留原型检索面板硬阴影。 */ }
.search-box label { display: block; margin: 18px 0 8px; font-weight: 900; }
.search-line { display: flex; gap: 12px; }
.search-line input { flex: 1; min-width: 0; min-height: 54px; padding: 10px 14px; border: 2px solid var(--ink); background: var(--paper-light); font: inherit; }
.filters { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 16px; }
.filters button, .quick-search button { min-height: 44px; padding: 7px 12px; border: 2px solid var(--ink); background: var(--paper-light); font-weight: 800; }
.filters button[aria-pressed='true'] { background: var(--blue); color: var(--paper-light); }
.quick-search { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-top: 18px; font-size: 14px; }
.quick-search button { min-height: 38px; background: transparent; }
.results { margin-top: 28px; }
.results-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 20px; margin-bottom: 14px; }
.results-head h3 { font-family: var(--serif); font-size: 27px; }
.result-list { display: grid; gap: 12px; }
.result-card { display: flex; align-items: center; gap: 20px; padding: 18px 20px; border: var(--line); border-left: 10px solid var(--blue); background: var(--paper-light); }
.result-card.is-music { border-left-color: var(--red); }
.result-card.is-catalog { border-left-color: var(--yellow); }
.result-card.is-story { border-left-color: var(--brown); }
.result-card.is-poetry { border-left-color: var(--green); }
.result-copy { flex: 1; min-width: 0; }
.result-kind { color: var(--blue); font-size: 13px; font-weight: 900; }
.result-card h4 { margin: 3px 0; font-family: var(--serif); font-size: 23px; }
.result-card p { margin: 3px 0; font-size: 14px; line-height: 1.65; }
.result-card .result-meta { font-weight: 800; }
.result-card > a { flex: 0 0 auto; font-weight: 900; text-underline-offset: 4px; }
.empty { padding: 28px; border: var(--line); background: var(--paper-light); text-align: center; }
.empty h3 { font-family: var(--serif); font-size: 26px; }
@media (max-width: 850px) { .hall-grid { grid-template-columns: 1fr; } .hall-card { min-height: 190px; } }
@media (max-width: 640px) { .hero { padding-block: 38px 30px; } .hero h1 { font-size: 38px; } .search-box { padding: 20px 16px; } .search-line { flex-direction: column; } .result-card { align-items: flex-start; flex-direction: column; gap: 8px; } }
</style>
