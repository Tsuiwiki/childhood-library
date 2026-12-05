<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getCatalogWork, listCatalogWorks } from '@/api/endpoints'
import type { CatalogWork, CatalogWorkSummary } from '@/api/types'

const route = useRoute(); const router = useRouter()
const q = ref(''); const category = ref(''); const categories = ['song', 'nursery_rhyme', 'folk_song', 'instrumental', 'original', 'unknown']
const works = ref<CatalogWorkSummary[]>([]); const selected = ref<CatalogWork | null>(null)
const error = ref(''); const loading = ref(false); const playing = ref<string | null>(null)
async function loadList() {
  loading.value = true; error.value = ''
  try { const result = await listCatalogWorks({q:q.value, category:category.value || undefined}); works.value = result.data?.items ?? [] }
  catch (e) { error.value = e instanceof Error ? e.message : '目录暂时无法读取'; works.value = [] }
  finally { loading.value = false }
}
async function openWork(id: string) {
  await router.push(`/catalog/${id}`)
}
async function loadDetail(id: string) {
  if (!id) { selected.value = null; return }
  error.value = ''
  try { const result = await getCatalogWork(id); selected.value = result.data }
  catch (e) { selected.value = null; error.value = e instanceof Error ? e.message : '作品详情暂时无法读取' }
}
async function play(path: string) {
  // A public audio source is used only when the API explicitly passed its publication gate.
  playing.value = path
}
watch([q, category], loadList)
watch(() => String(route.params.id ?? ''), loadDetail, {immediate:true})
onMounted(loadList)
</script>

<template>
  <main class="shell api-catalog">
    <RouterLink to="/catalog">← 作品目录</RouterLink>
    <template v-if="!route.params.id">
      <h1>作品目录</h1>
      <label>关键词搜索<input v-model="q" type="search" placeholder="作品名、别名或简介"></label>
      <label>作品类别<select v-model="category"><option value="">全部类别</option><option v-for="item in categories" :key="item" :value="item">{{ item }}</option></select></label>
      <p v-if="loading" role="status">正在载入目录…</p><p v-else-if="error" role="alert">{{ error }}</p>
      <ul v-else><li v-for="work in works" :key="work.id"><button type="button" @click="openWork(work.id)">{{ work.title }}<small>{{ work.category }} · {{ work.summary || '简介待补' }}</small></button></li><li v-if="!works.length">没有匹配的已发布作品。</li></ul>
    </template>
    <section v-else-if="selected" aria-labelledby="detail-title">
      <h1 id="detail-title">{{ selected.title }}</h1><p>{{ selected.summary }}</p><p>{{ selected.historical_context }}</p>
      <dl class="states"><template v-for="(value, key) in {research:selected.research_status, rights:selected.rights_status, quality:selected.quality_status, access:selected.access_method, publication:selected.publication_status}" :key="key"><dt>{{ key }}</dt><dd>{{ value }}</dd></template></dl>
      <h2>演唱与录音版本</h2>
      <article v-for="version in selected.versions" :key="version.id" class="version">
        <h3>{{ version.version_label || version.performer || version.ensemble || '未命名版本' }}</h3>
        <p>{{ version.performer }} {{ version.ensemble }} · 录音 {{ version.recording_year || '待核' }} · 发行 {{ version.release_year || '待核' }} · {{ version.album }}</p>
        <p><strong>来源证据：</strong><a v-if="version.source?.url" :href="version.source.url" target="_blank" rel="noopener noreferrer">{{ version.source.title || version.source.publisher || version.source.url }}</a><span v-else>来源待补</span> · 核验 {{ version.source?.verification_status || 'unchecked' }}</p>
        <p>权利：{{ version.rights.status }} {{ version.rights.license }} · 发布：{{ version.publication_status }}</p>
        <button v-if="version.playback_url" type="button" @click="play(version.playback_url)">播放已审核版本</button><span v-else>当前没有公开播放入口</span>
      </article>
      <p v-if="playing" role="status">播放路径：{{ playing }}</p>
      <audio v-if="playing" controls :src="playing">浏览器无法播放此音频。</audio>
      <p v-if="!selected.versions.length">尚无录音版本资料。</p>
    </section>
    <p v-else-if="error" role="alert">{{ error }}</p>
  </main>
</template>

<style scoped>
.api-catalog{padding-block:36px 70px}.api-catalog h1{font:900 clamp(36px,5vw,56px)/1.2 var(--serif);margin:22px 0}.api-catalog label{display:inline-grid;gap:8px;margin:0 18px 20px 0;font-weight:800}.api-catalog input,.api-catalog select{min-height:44px;padding:8px 12px;border:2px solid var(--ink);background:var(--paper-light)}.api-catalog ul{list-style:none;padding:0;display:grid;gap:10px}.api-catalog li button{width:100%;text-align:left;padding:14px;border:2px solid var(--ink);background:var(--paper-light);font-weight:900}.api-catalog small{display:block;margin-top:6px;font-weight:500}.states{display:grid;grid-template-columns:max-content 1fr;gap:8px 20px}.states dt{font-weight:900;text-transform:capitalize}.states dd{margin:0}.version{padding:16px;margin:14px 0;border:2px solid var(--ink);background:var(--paper-light)}
</style>
