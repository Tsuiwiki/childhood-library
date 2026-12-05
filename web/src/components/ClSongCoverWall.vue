<script setup lang="ts">
import { computed } from 'vue'

export type CoverWallStatus = 'audible' | 'scored' | 'catalog'

export interface CoverWallSong {
  slug: string
  title: string
  /** 形如 'song-assets/CN-C01-cover.svg' 的站点根相对路径 */
  cover?: string
  coverAlt?: string
  status: CoverWallStatus
  /** 形如 '1930 年' 或 '1900—1948' */
  era?: string
  region?: string
  specialty?: string
  /** 可选：给出后标题渲染为站内链接，交给调用方决定目标路由 */
  to?: string
}

const props = withDefaults(defineProps<{
  songs: CoverWallSong[]
  columns?: number
}>(), {
  columns: 4,
})

const statusLabels: Record<CoverWallStatus, string> = {
  audible: '可听',
  scored: '有词谱',
  catalog: '仅目录',
}

/**
 * 资产路径规则与 @/research/samples#assetUrl 保持一致：静态资产挂在站点根，
 * 这里本地复刻一份，避免组件反向依赖 @/research/*。
 */
function coverUrl(path: string): string {
  return `/${path.replace(/^\/+/, '')}`
}

const summary = computed(() => {
  const counts: Record<CoverWallStatus, number> = { audible: 0, scored: 0, catalog: 0 }
  let missingCover = 0
  for (const song of props.songs) {
    if (song.status === 'audible' || song.status === 'scored' || song.status === 'catalog') {
      counts[song.status] += 1
    }
    if (!song.cover) missingCover += 1
  }
  return { total: props.songs.length, counts, missingCover }
})

/**
 * 桌面固定 4 列（视觉规范 v1.1 §05 规则 1）。
 * 5–8 列被明令禁止：卡宽会掉到 236px / 142px，封面墨框随之从 3.0px 细到
 * 1.42px —— 低于全站 1.6px 描边下限，整卡读作「图被贴进框」而不是一张纸。
 * 响应式沿用规范给的 ≤1000px 3 列 / ≤640px 2 列。
 */
const gridStyle = computed(() => ({
  '--cl-cover-wall-columns': String(Math.min(4, Math.max(2, Math.round(props.columns)))),
}))

function hint(song: CoverWallSong): string | undefined {
  const parts = [song.region, song.specialty].filter((part): part is string => Boolean(part))
  return parts.length ? parts.join(' · ') : undefined
}
</script>

<template>
  <section class="cl-cover-wall" aria-label="儿歌封面墙">
    <header class="cl-cover-wall__head">
      <h2 class="cl-cover-wall__title">儿歌封面墙</h2>
      <p class="cl-cover-wall__lead">
        按登记顺序排开的封面。点标与星图用同一套形状区分素材状态：实心＝可听，半实＝有词谱，空心＝仅目录。
      </p>
      <p class="cl-cover-wall__summary" role="status" aria-live="polite">
        <span class="cl-cover-wall__count">共 {{ summary.total }} 首</span>
        <span class="cl-cover-wall__stat">可听 {{ summary.counts.audible }} 首</span>
        <span class="cl-cover-wall__stat">有词谱 {{ summary.counts.scored }} 首</span>
        <span class="cl-cover-wall__stat">仅目录 {{ summary.counts.catalog }} 首</span>
        <span v-if="summary.missingCover" class="cl-cover-wall__pending-count">封面待采集 {{ summary.missingCover }} 首</span>
      </p>
    </header>

    <ol v-if="songs.length" class="cl-cover-wall__grid" :style="gridStyle">
      <li v-for="song in songs" :key="song.slug" class="cl-cover-wall__item">
        <article class="cl-cover-wall__card" :title="hint(song)">
          <div class="cl-cover-wall__cover">
            <img
              v-if="song.cover"
              class="cl-cover-wall__image"
              :src="coverUrl(song.cover)"
              :alt="song.coverAlt || `《${song.title}》封面`"
              width="800"
              height="600"
              loading="lazy"
              decoding="async"
            >
            <!-- 缺封面是"待补"，不是"加载失败"：虚线纸签 + 明确的待采集文案 -->
            <div
              v-else
              class="cl-cover-wall__pending"
              role="img"
              :aria-label="`《${song.title}》封面待采集`"
            >
              <span class="cl-cover-wall__pending-mark" aria-hidden="true">＋</span>
              <span class="cl-cover-wall__pending-text">待采集</span>
            </div>
          </div>
          <div class="cl-cover-wall__body">
            <h3 class="cl-cover-wall__song">
              <RouterLink v-if="song.to" class="cl-cover-wall__link" :to="song.to">{{ song.title }}</RouterLink>
              <template v-else>{{ song.title }}</template>
            </h3>
            <p class="cl-cover-wall__meta">
              <span class="cl-cover-wall__status" :class="`is-${song.status}`">
                <span class="cl-cover-wall__dot" aria-hidden="true"></span>
                <span class="cl-cover-wall__badge">{{ statusLabels[song.status] }}</span>
              </span>
              <span v-if="song.era" class="cl-cover-wall__era">{{ song.era }}</span>
            </p>
          </div>
        </article>
      </li>
    </ol>

    <p v-else class="cl-cover-wall__empty">封面墙还没有收录条目。目录登记完成的作品会在这里逐张出现。</p>
  </section>
</template>

<style scoped>
/* 纸签造型沿用原型作品卡：3px 墨边 + 5px 硬阴影，悬停只做两像素的物理位移。 */
.cl-cover-wall { min-width: 0; }
.cl-cover-wall__head { margin-bottom: 16px; }
.cl-cover-wall__title { margin: 0 0 6px; font-family: var(--serif); font-size: clamp(24px, 3vw, 32px); font-weight: 900; }
.cl-cover-wall__lead { margin: 0 0 10px; max-width: 680px; color: var(--ink-soft); font-size: 14px; }
.cl-cover-wall__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 14px;
  margin: 0;
  padding: 8px 14px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  font-size: 13px;
  font-weight: 800;
}
.cl-cover-wall__count { font-family: var(--serif); font-size: 18px; font-weight: 900; }
.cl-cover-wall__stat { color: var(--ink-soft); }
.cl-cover-wall__pending-count {
  padding: 1px 8px;
  border: 2px dashed var(--ink);
  font-size: 12px;
  font-weight: 900;
}

.cl-cover-wall__grid {
  display: grid;
  grid-template-columns: repeat(var(--cl-cover-wall-columns, 5), minmax(0, 1fr));
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cl-cover-wall__item { min-width: 0; }
.cl-cover-wall__card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border: var(--line);
  background: var(--paper-light);
  box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 沿用原型作品卡硬阴影。 */
  transition: translate .15s ease, box-shadow .15s ease;
}
.cl-cover-wall__card:hover { translate: -2px -2px; box-shadow: 7px 7px 0 var(--ink); }

.cl-cover-wall__cover {
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-bottom: var(--line);
  background: var(--paper);
}
.cl-cover-wall__image { display: block; width: 100%; height: 100%; object-fit: cover; }
.cl-cover-wall__pending {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  height: 100%;
  min-height: 88px;
  border: 2px dashed var(--ink);
  background: var(--paper);
  color: var(--ink-soft);
}
.cl-cover-wall__pending-mark { font-size: 20px; line-height: 1; font-weight: 900; color: var(--ink); }
.cl-cover-wall__pending-text { font-size: 11px; font-weight: 900; letter-spacing: .14em; }

.cl-cover-wall__body { display: flex; flex: 1; flex-direction: column; gap: 6px; padding: 11px 12px 12px; }
.cl-cover-wall__song {
  margin: 0;
  font-family: var(--serif);
  font-size: 17px;
  font-weight: 900;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.cl-cover-wall__link { text-decoration: none; }
.cl-cover-wall__link:hover { text-decoration: underline; text-underline-offset: 4px; }
.cl-cover-wall__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 10px;
  margin: 0;
  font-size: 12px;
}
/* 三种采集状态靠点标与徽标双重区分，点标形状与星图完全一致：
 * 实心＝可听、半实 45%＝有词谱、空心＝仅目录。
 * 徽标样式对齐视觉规范 v1.1：墨底实心 / 描边 / 虚线，圆角 0。 */
.cl-cover-wall__status { display: inline-flex; align-items: center; gap: 6px; font-weight: 900; }
.cl-cover-wall__badge {
  padding: 2px 8px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  font-size: 12px;
  line-height: 18px;
  font-weight: 800;
}
.cl-cover-wall__status.is-audible .cl-cover-wall__badge { background: var(--ink); color: var(--paper-light); }
.cl-cover-wall__status.is-scored .cl-cover-wall__badge { background: transparent; }
.cl-cover-wall__status.is-catalog .cl-cover-wall__badge { border-style: dashed; background: transparent; }
/* 点标：与 .dot--solid / .dot--half / .dot--open 同义（视觉规范 v1.1 §02）。
 * 直径 10px，比星图节点的 12px 小一号 —— 封面墙卡片密，点标只作扫读辅助。 */
.cl-cover-wall__dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  color: var(--ink);
  background: currentColor;
}
.cl-cover-wall__status.is-scored .cl-cover-wall__dot {
  background: color-mix(in srgb, currentColor 45%, transparent);
  box-shadow: inset 0 0 0 2px currentColor;
}
.cl-cover-wall__status.is-catalog .cl-cover-wall__dot {
  background: none;
  box-shadow: inset 0 0 0 2px currentColor;
}
.cl-cover-wall__era { color: var(--ink-soft); font-weight: 700; }
.cl-cover-wall__empty {
  margin: 0;
  padding: 26px;
  border: 2px dashed var(--ink);
  background: var(--paper-light);
  font-size: 15px;
  color: var(--ink-soft);
}

@media (max-width: 1000px) {
  .cl-cover-wall__grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .cl-cover-wall__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .cl-cover-wall__song { font-size: 15px; }
  .cl-cover-wall__body { padding: 9px 10px 10px; }
}
</style>
