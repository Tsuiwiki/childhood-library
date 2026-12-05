<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ClCard from '@/components/ClCard.vue'
import ClFilterBar from '@/components/ClFilterBar.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { getCatalogWork, listCatalogWorks } from '@/api/endpoints'
import {
  STATUS_DIMENSIONS,
  WORK_TYPE_FILTERS,
  publicationStatusLabel,
  rightsStatusLabel,
  verificationStatusLabel,
  versionKindLabel,
  workTypeLabel,
  type StatusLabel,
} from '@/api/labels'
import type { CatalogRecording, CatalogWork, CatalogWorkSummary } from '@/api/types'

// The API reads at most 100 rows per request (app/api/v1/catalog.py L96), so
// one window is fetched and paged locally. A total count endpoint does not
// exist yet; the count shown is therefore the size of this window.
const API_WINDOW = 100
const PAGE_SIZE = 12

const route = useRoute()
const { playTrack } = useAudioPlayer()

const query = ref('')
const category = ref('all')
const page = ref(1)
const works = ref<CatalogWorkSummary[]>([])
const loading = ref(false)
const listError = ref('')

const selected = ref<CatalogWork | null>(null)
const detailLoading = ref(false)
const detailError = ref('')

const workId = computed(() => String(route.params.id ?? ''))
const isDetail = computed(() => workId.value.length > 0)
const hasFilter = computed(() => query.value.trim().length > 0 || category.value !== 'all')
const totalPages = computed(() => Math.max(1, Math.ceil(works.value.length / PAGE_SIZE)))
const pageItems = computed(() =>
  works.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)

function categoryOf(work: CatalogWorkSummary): StatusLabel {
  return workTypeLabel(work.category)
}

async function loadList(): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    const result = await listCatalogWorks({
      q: query.value,
      category: category.value === 'all' ? undefined : category.value,
      limit: API_WINDOW,
      offset: 0,
    })
    works.value = result.data?.items ?? []
  } catch (error) {
    listError.value = error instanceof Error ? error.message : '目录暂时无法读取'
    works.value = []
  } finally {
    loading.value = false
  }
}

async function loadDetail(id: string): Promise<void> {
  if (!id) {
    selected.value = null
    detailError.value = ''
    return
  }
  detailLoading.value = true
  detailError.value = ''
  try {
    const result = await getCatalogWork(id)
    selected.value = result.data
  } catch (error) {
    selected.value = null
    detailError.value = error instanceof Error ? error.message : '作品详情暂时无法读取'
  } finally {
    detailLoading.value = false
  }
}

function clearFilters(): void {
  query.value = ''
  category.value = 'all'
  page.value = 1
}

function playVersion(work: CatalogWork, version: CatalogRecording): void {
  if (!version.playback_url) return
  playTrack({
    id: version.id,
    title: version.version_label || work.title,
    source: version.playback_url,
    kicker: '已审核公开录音 · 入口由发布门禁签发',
    fileLabel: version.album || version.performer || version.ensemble || '公开播放入口',
    kind: 'catalog',
  })
}

watch([query, category], () => {
  page.value = 1
  void loadList()
})
watch(workId, (id) => void loadDetail(id), { immediate: true })
onMounted(() => {
  if (!isDetail.value) void loadList()
})
</script>

<template>
  <main class="shell catalog-page">
    <template v-if="!isDetail">
      <header class="catalog-hero">
        <nav class="catalog-context" aria-label="目录导航">
          <RouterLink to="/library">← 资料总览</RouterLink>
          <RouterLink to="/music/catalog">百年儿歌目录</RouterLink>
          <RouterLink to="/works">已有录音</RouterLink>
        </nav>
        <h1>已发布作品</h1>
        <p class="catalog-lead">
          这里只显示已经走完发布门禁的作品：研究复核、权利核验、质量评估与正式发布四项全部通过，
          才会在目录里出现。页面的数据来自数据库接口，不是本地整理的清单。
        </p>
        <details class="catalog-note">
          <summary>它和「百年儿歌目录」有什么不同</summary>
          <p>
            「百年儿歌目录」是《中国儿童歌曲百年经典》的公开目录登记，包含待采集的条目；
            「已有录音」是内部研究试听，权利待核的录音只限内部使用。
            本页只有真正发布出来的作品，两个页面的收录标准不同，不能互相替代。
          </p>
        </details>
      </header>

      <section class="catalog-filter" aria-labelledby="catalog-filter-title">
        <h2 id="catalog-filter-title" class="visually-hidden">搜索和筛选已发布作品</h2>
        <ClFilterBar
          v-model="query"
          :filters="WORK_TYPE_FILTERS"
          :active="category"
          placeholder="搜索作品名、别名或简介"
          @update:active="category = $event"
          @reset="clearFilters"
        />
        <p class="catalog-count" role="status" aria-live="polite">
          找到 {{ works.length }} 部已发布作品；当前第 {{ page }} / {{ totalPages }} 页。
        </p>
      </section>

      <p v-if="loading" class="catalog-status" role="status">正在读取已发布作品…</p>
      <p v-else-if="listError" class="catalog-error" role="alert">{{ listError }}</p>

      <section v-else-if="pageItems.length" class="catalog-grid" aria-label="已发布作品列表">
        <ClCard
          v-for="work in pageItems"
          :key="work.id"
          class="catalog-card"
          :title="work.title"
          :kicker="categoryOf(work).label"
          :tone="categoryOf(work).tone"
          badge="已发布"
        >
          <p class="card-summary">{{ work.summary || '简介待补' }}</p>
          <p v-if="work.aliases.length" class="card-aliases">又名：{{ work.aliases.join('、') }}</p>
          <template #footer>
            <RouterLink class="card-link" :to="`/catalog/${work.id}`">查看详情 →</RouterLink>
          </template>
        </ClCard>
      </section>

      <section v-else-if="hasFilter" class="catalog-empty" role="status">
        <h2>没有匹配的已发布作品</h2>
        <p>可以缩短关键词，或恢复全部类别。</p>
        <button type="button" @click="clearFilters">清空搜索与筛选</button>
      </section>

      <section v-else class="catalog-empty" role="status">
        <h2>还没有作品通过发布门禁</h2>
        <p>
          这不是故障。作品要同时满足研究复核、权利核验、质量评估和正式发布，
          才会出现在这里；目前还没有作品走完这一步，所以目录是空的。
        </p>
        <p>研究中的条目仍然保留在下面两个页面：</p>
        <div class="empty-links">
          <RouterLink to="/music/catalog">→ 百年儿歌目录</RouterLink>
          <RouterLink to="/works">→ 已有录音</RouterLink>
        </div>
      </section>

      <nav v-if="!loading && works.length > PAGE_SIZE" class="catalog-pagination" aria-label="目录分页">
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
    </template>

    <template v-else>
      <nav class="catalog-context" aria-label="目录导航">
        <RouterLink to="/catalog">← 已发布作品</RouterLink>
        <RouterLink to="/music/catalog">百年儿歌目录</RouterLink>
      </nav>

      <p v-if="detailLoading" class="catalog-status" role="status">正在读取作品详情…</p>
      <section v-else-if="selected" class="catalog-detail" aria-labelledby="detail-title">
        <h1 id="detail-title">{{ selected.title }}</h1>
        <p class="catalog-lead">{{ selected.summary || '暂无简介。' }}</p>
        <p v-if="selected.historical_context" class="catalog-context-text">{{ selected.historical_context }}</p>

        <h2 class="section-heading">五个维度的当前状态</h2>
        <p class="section-hint">
          研究、权利、质量、访问与发布是五个独立维度，不能合成一个「已审核」标记。
        </p>
        <div class="state-grid">
          <ClCard
            v-for="dimension in STATUS_DIMENSIONS"
            :key="dimension.key"
            class="state-card"
            :title="dimension.describe(selected[dimension.key]).label"
            :kicker="dimension.name"
            :tone="dimension.describe(selected[dimension.key]).tone"
          >
            <p>{{ dimension.name }}：{{ dimension.describe(selected[dimension.key]).label }}</p>
          </ClCard>
        </div>

        <h2 class="section-heading">演唱与录音版本</h2>
        <div v-if="selected.versions.length" class="version-grid">
          <ClCard
            v-for="version in selected.versions"
            :key="version.id"
            class="version-card"
            :title="version.version_label || version.performer || version.ensemble || '未命名版本'"
            :kicker="versionKindLabel(version.version_kind).label"
            :tone="versionKindLabel(version.version_kind).tone"
            :badge="publicationStatusLabel(version.publication_status).label"
          >
            <p class="version-line">
              演唱：{{ version.performer || '待补' }}
              <template v-if="version.ensemble"> · {{ version.ensemble }}</template>
            </p>
            <p class="version-line">
              录音 {{ version.recording_year || '待核' }} · 发行 {{ version.release_year || '待核' }}
              <template v-if="version.album"> · 《{{ version.album }}》</template>
              <template v-if="version.label"> · {{ version.label }}</template>
            </p>
            <p class="version-line">
              来源证据：
              <a
                v-if="version.source?.url"
                :href="version.source.url"
                target="_blank"
                rel="noopener noreferrer"
              >{{ version.source.title || version.source.publisher || version.source.url }}</a>
              <span v-else>来源待补</span>
              · 核验 {{ verificationStatusLabel(version.source?.verification_status).label }}
            </p>
            <p class="version-line">
              权利：{{ rightsStatusLabel(version.rights.status).label }}
              <template v-if="version.rights.license"> · {{ version.rights.license }}</template>
              <template v-if="version.rights.holder"> · {{ version.rights.holder }}</template>
            </p>
            <template #footer>
              <button
                v-if="version.playback_url"
                class="play-button"
                type="button"
                :data-play="version.id"
                @click="playVersion(selected, version)"
              >播放已审核版本 ▶</button>
              <span v-else class="no-playback">当前没有公开播放入口</span>
            </template>
          </ClCard>
        </div>
        <p v-else class="catalog-status">尚无录音版本资料。</p>
      </section>
      <section v-else class="catalog-empty" role="status">
        <h2>读不到这部作品</h2>
        <p>{{ detailError || '作品可能已经下线，或不在已发布范围内。' }}</p>
        <RouterLink class="empty-back" to="/catalog">← 返回已发布作品</RouterLink>
      </section>
    </template>
  </main>
</template>

<style scoped>
/* Layout language follows design-demos/works.html and the research catalogue
   page: paper cards with a hard offset shadow, one filter card, one grid. */
.catalog-page { padding-block: 40px 64px; }
.catalog-context { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-bottom: 18px; font-size: 14px; font-weight: 900; }
.catalog-context a { text-underline-offset: 4px; }
.catalog-hero { max-width: 860px; margin-bottom: 26px; }
.catalog-hero h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(38px, 5vw, 56px); font-weight: 900; line-height: 1.2; }
.catalog-lead { margin-bottom: 14px; font-size: 17px; line-height: 1.85; }
.catalog-note { padding: 0; border-left: 5px solid var(--blue); background: var(--paper-light); }
.catalog-note summary { padding: 10px 14px; font-size: 14px; font-weight: 900; cursor: pointer; }
.catalog-note p { margin: 0; padding: 0 14px 12px; font-size: 14px; line-height: 1.8; color: var(--ink-soft); }
.catalog-filter { margin-bottom: 26px; padding: 20px; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 沿用录音页筛选卡硬阴影。 */ }
.catalog-count { margin: 14px 0 0; font-weight: 800; }
.catalog-status { font-weight: 800; }
.catalog-error { padding: 14px 16px; border: var(--line); background: #f8d9d4; font-weight: 800; }
.catalog-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
.catalog-card { min-width: 0; }
.card-summary { margin: 0 0 6px; line-height: 1.7; }
.card-aliases { margin: 0; font-size: 13px; color: var(--ink-soft); }
.card-link { font-weight: 900; text-underline-offset: 4px; }
.catalog-empty { grid-column: 1 / -1; padding: 30px 24px; border: var(--line); background: var(--yellow); }
.catalog-empty h2 { font-family: var(--serif); font-size: 28px; }
.catalog-empty p { max-width: 720px; line-height: 1.8; }
.empty-links { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-top: 12px; font-weight: 900; }
.empty-links a { text-underline-offset: 4px; }
.empty-back { font-weight: 900; text-underline-offset: 4px; }
.catalog-empty button { min-height: 44px; padding: 8px 13px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 14px; font-weight: 800; }
.catalog-pagination { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; margin-top: 30px; }
.catalog-pagination button { min-height: 44px; padding: 8px 13px; border: 2px solid var(--ink); background: var(--paper); font-size: 14px; font-weight: 800; }
.catalog-pagination button[aria-current="page"] { background: var(--blue); color: var(--paper-light); }
.catalog-pagination button:disabled { cursor: not-allowed; opacity: .55; }
.catalog-detail h1 { margin-bottom: 12px; font-family: var(--serif); font-size: clamp(34px, 4.4vw, 50px); font-weight: 900; line-height: 1.25; }
.catalog-context-text { max-width: 820px; font-size: 15px; line-height: 1.9; color: var(--ink-soft); }
.section-heading { margin: 34px 0 6px; font-family: var(--serif); font-size: clamp(24px, 2.6vw, 32px); font-weight: 900; }
.section-hint { margin-bottom: 16px; font-size: 14px; color: var(--ink-soft); }
.state-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; }
.state-card { min-width: 0; }
.state-card p { margin: 0; font-size: 13px; }
.version-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.version-card { min-width: 0; }
.version-line { margin: 0 0 6px; font-size: 14px; line-height: 1.65; }
.version-line:last-of-type { margin-bottom: 0; }
.version-line a { font-weight: 800; text-underline-offset: 3px; }
.play-button { min-height: 42px; padding: 7px 12px; border: 2px solid var(--ink); background: var(--yellow); font-size: 13px; font-weight: 900; }
.no-playback { font-size: 13px; font-weight: 800; color: var(--ink-soft); }

@media (max-width: 1050px) {
  .catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .state-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 720px) {
  .catalog-grid, .version-grid { grid-template-columns: 1fr; }
  .state-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .catalog-pagination button { width: 100%; }
}
</style>
