<script setup lang="ts">
import { computed, ref } from 'vue'

export type StarStatus = 'audible' | 'scored' | 'catalog'

export interface StarSong {
  slug: string
  title: string
  /** 精确创作或出版年，可能缺 */
  year?: number
  /** 形如 '1900—1948' 的卷年代区间 */
  eraRange?: string
  /** 多个卷年代 */
  eras?: string[]
  specialty?: string
  specialtyId?: string
  status: StarStatus
  /** 有专属插画 -> 半径 6px；无插画 -> 半径 4px */
  hasCover?: boolean
}

const props = withDefaults(defineProps<{
  songs: StarSong[]
  /** specialtyId -> 色值；未给出的专题走内置的 8 色 fallback */
  specialtyColors?: Record<string, string>
}>(), {
  specialtyColors: () => ({}),
})

const emit = defineEmits<{ (e: 'select', slug: string): void }>()

/* ---- 视觉规范 v1.1（docs/visual-spec-v1.html）：绘图区 1040 × 544 ---- */
const PLOT_W = 1040
const PLOT_H = 544
const ZONE_HEADER = 52      // 分段标题带的高度
const ZONE_PAD = 14         // 分段内边距
const NODE_SPACING = 30     // 节点最小中心距（规范实测 36—43px）
const HIT_SIZE = 24         // 命中区 24×24 透明矩形
const FOCUS_SIZE = 28       // 焦点环 24 + 2×2 offset
const RADIUS_WITH_COVER = 6 // 有专属插画
const RADIUS_BOOK_ONLY = 4  // 仅书目

type SegmentId = 'unknown' | 'early' | 'gap' | 'late'

/** 分段：段宽固定，点距自适应。 */
const SEGMENT_DEFS: { id: SegmentId; label: string; note: string; width: number }[] = [
  { id: 'unknown', label: '年代待考', note: '位置不代表年代', width: 240 },
  { id: 'early', label: '1900—1948', note: '', width: 470 },
  { id: 'gap', label: '1949—1999', note: '尚未采集', width: 88 },
  { id: 'late', label: '2000—2015', note: '', width: 242 },
]

const STATUS_LABELS: Record<StarStatus, string> = {
  audible: '可听',
  scored: '有词谱',
  catalog: '仅目录',
}

/** 8 个专题的夜间档色相（星图节点 fill / stroke）。 */
const FALLBACK_SPECIALTY_COLORS: Record<string, string> = {
  childhood: '#ff7a63',
  nature: '#a2cc5f',
  play: '#f7ce56',
  lullaby: '#7fa6ef',
  classical: '#d3a273',
  world: '#64c5bc',
  forgotten: '#b096dd',
  original: '#f2899f',
}
const SPARE_HUES = ['#ff7a63', '#a2cc5f', '#f7ce56', '#7fa6ef', '#d3a273', '#64c5bc', '#b096dd', '#f2899f']

const ERA_PATTERN = /(\d{4})\s*[—–\-~至]\s*(\d{4})/

interface EraRange {
  start: number
  end: number
  text: string
}

interface Node {
  slug: string
  title: string
  x: number
  y: number
  r: number
  fill: string
  /** 只有半实节点需要 45% 的填充，实心与空心都不渲染这个属性 */
  fillOpacity: number | undefined
  stroke: string
  strokeWidth: number
  color: string
  eraLabel: string
  statusLabel: string
  label: string
}

interface Segment {
  id: SegmentId
  label: string
  note: string
  x: number
  width: number
  count: number
  nodes: Node[]
}

function parseEra(value?: string): EraRange | null {
  if (!value) return null
  const matched = ERA_PATTERN.exec(value)
  if (!matched) return null
  const first = Number(matched[1])
  const second = Number(matched[2])
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null
  return { start: Math.min(first, second), end: Math.max(first, second), text: value }
}

function segmentFor(year: number): SegmentId {
  if (year <= 1948) return 'early'
  if (year <= 1999) return 'gap'
  return 'late'
}

/**
 * 一次遍历产出全部分段、节点与计数：模板里不再另算，
 * 避免同一份数据在两个地方算出两个数。
 */
const model = computed<{ segments: Segment[]; counts: Record<string, number>; colorMap: Map<string, string> }>(() => {
  const colorMap = new Map<string, string>()
  const spare = [...SPARE_HUES]
  const counts: Record<string, number> = { total: 0, audible: 0, scored: 0, catalog: 0, withCover: 0 }
  const buckets: Record<SegmentId, { order: number; year: number | null; node: Omit<Node, 'x' | 'y'> }[]> = {
    unknown: [],
    early: [],
    gap: [],
    late: [],
  }

  props.songs.forEach((song, order) => {
    const exactYear = typeof song.year === 'number' && Number.isFinite(song.year) ? song.year : null
    const era = parseEra(song.eraRange) ?? parseEra(song.eras?.[0])
    const year = exactYear !== null ? exactYear : era ? Math.round((era.start + era.end) / 2) : null
    const segment: SegmentId = year === null ? 'unknown' : segmentFor(year)

    counts.total += 1
    if (song.status === 'audible' || song.status === 'scored' || song.status === 'catalog') {
      counts[song.status] += 1
    }
    if (song.hasCover) counts.withCover += 1

    const id = song.specialtyId
    if (id && !colorMap.has(id)) {
      const provided = props.specialtyColors?.[id]
      const known = FALLBACK_SPECIALTY_COLORS[id]
      colorMap.set(id, provided || known || spare.shift() || '#8b96b8')
    }
    const color = colorMap.get(id ?? '') ?? '#8b96b8'

    const radius = song.hasCover ? RADIUS_WITH_COVER : RADIUS_BOOK_ONLY
    const solid = song.status === 'audible'
    const half = song.status === 'scored'
    const eraLabel = exactYear !== null ? `${exactYear} 年` : era ? era.text : '年代待考'
    const statusLabel = STATUS_LABELS[song.status] ?? '仅目录'

    buckets[segment].push({
      order,
      year,
      node: {
        slug: song.slug,
        title: song.title,
        r: radius,
        fill: solid ? color : half ? color : 'none',
        fillOpacity: half ? 0.45 : solid ? 1 : undefined,
        stroke: color,
        strokeWidth: solid ? 0 : 2,
        color,
        eraLabel,
        statusLabel,
        label: `${song.title}，${eraLabel}${song.specialty ? `，${song.specialty}` : ''}，${statusLabel}`,
      },
    })
  })

  const segments: Segment[] = []
  let offset = 0
  for (const def of SEGMENT_DEFS) {
    const items = buckets[def.id].slice()
    // 有年代的按年份排序，没有年代的保持传入顺序。
    if (def.id !== 'unknown') items.sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.order - b.order)

    const usableW = def.width - ZONE_PAD * 2
    const usableH = PLOT_H - ZONE_HEADER - ZONE_PAD * 2
    const count = items.length
    const cols = Math.max(1, Math.min(count || 1, Math.floor(usableW / NODE_SPACING)))
    const rows = count ? Math.ceil(count / cols) : 0
    const spacingX = usableW / cols
    const spacingY = rows ? Math.min(NODE_SPACING, usableH / rows) : NODE_SPACING
    const startY = ZONE_HEADER + ZONE_PAD + (usableH - rows * spacingY) / 2

    const nodes: Node[] = items.map((item, index) => {
      const col = Math.floor(index / rows)
      const row = index % rows
      // 蛇形填列：相邻列上下交替，视觉上不至于排成一条直线。
      const rowY = col % 2 === 0 ? row : rows - 1 - row
      return {
        ...item.node,
        x: offset + ZONE_PAD + col * spacingX + spacingX / 2,
        y: startY + rowY * spacingY + spacingY / 2,
      }
    })

    segments.push({ ...def, x: offset, count, nodes })
    offset += def.width
  }

  return { segments, counts, colorMap }
})

const counts = computed(() => model.value.counts)
const nodes = computed(() => model.value.segments.flatMap((segment) => segment.nodes))

const specialtyLegend = computed(() => {
  const seen = new Map<string, { name: string; color: string }>()
  for (const song of props.songs) {
    const id = song.specialtyId
    if (!id || seen.has(id)) continue
    seen.set(id, {
      name: song.specialty || id,
      color: model.value.colorMap.get(id) ?? '#8b96b8',
    })
  }
  return [...seen.entries()].map(([id, item]) => ({ id, name: item.name, color: item.color }))
})

const hoveredSlug = ref<string | null>(null)
const hoveredNode = computed(() => nodes.value.find((node) => node.slug === hoveredSlug.value) ?? null)
const tipStyle = computed(() => {
  const node = hoveredNode.value
  if (!node) return {}
  return {
    left: `${(node.x / PLOT_W) * 100}%`,
    top: `${(node.y / PLOT_H) * 100}%`,
  }
})

const svgLabel = computed(() => {
  const parts = model.value.segments
    .filter((segment) => segment.id !== 'gap')
    .map((segment) => `${segment.label} ${segment.count} 首`)
  return `儿歌星图：共 ${counts.value.total} 首作品，按年代分为 ${parts.join('、')}；1949—1999 尚未采集。纵向位置仅用于排布，不代表含义。`
})

function setHover(slug: string | null): void {
  hoveredSlug.value = slug
}

function onPointKeydown(event: KeyboardEvent, slug: string): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('select', slug)
  }
}
</script>

<template>
  <section class="cl-constellation" aria-label="儿歌星图">
    <div class="cl-constellation__panel">
      <h2 class="cl-constellation__title">儿歌星图</h2>
      <p class="cl-constellation__caption">
        共 {{ counts.total }} 首 · {{ counts.total }} 个节点 ·
        可听 {{ counts.audible }} 首 · 有词谱 {{ counts.scored }} 首 · 仅目录 {{ counts.catalog }} 首
      </p>

      <div class="cl-constellation__scroll">
        <div class="cl-constellation__plot">
          <svg
            class="cl-constellation__svg"
            :viewBox="`0 0 ${PLOT_W} ${PLOT_H}`"
            role="img"
            :aria-label="svgLabel"
            preserveAspectRatio="xMidYMid meet"
          >
            <title>{{ svgLabel }}</title>

            <!-- 分段底色：两个年代段用浅一档的夜色，灰带用 --night-gap -->
            <rect
              v-for="segment in model.segments"
              :key="segment.id"
              class="cl-constellation__zone"
              :class="`is-${segment.id}`"
              :x="segment.x"
              y="0"
              :width="segment.width"
              :height="PLOT_H"
            />
            <text
              v-for="segment in model.segments"
              :key="`${segment.id}-label`"
              class="cl-constellation__zone-label"
              :x="segment.x + ZONE_PAD"
              :y="22"
            >{{ segment.label }}</text>
            <text
              v-for="segment in model.segments"
              :key="`${segment.id}-note`"
              class="cl-constellation__zone-note"
              :x="segment.x + ZONE_PAD"
              :y="40"
            >{{ segment.note || `${segment.count} 首` }}</text>

            <g
              v-for="node in nodes"
              :key="node.slug"
              class="cl-constellation__point"
              role="button"
              tabindex="0"
              :aria-label="node.label"
              @click="emit('select', node.slug)"
              @keydown="onPointKeydown($event, node.slug)"
              @mouseenter="setHover(node.slug)"
              @mouseleave="setHover(null)"
              @focus="setHover(node.slug)"
              @blur="setHover(null)"
            >
              <rect
                class="cl-constellation__hit"
                :x="node.x - HIT_SIZE / 2"
                :y="node.y - HIT_SIZE / 2"
                :width="HIT_SIZE"
                :height="HIT_SIZE"
              />
              <circle
                class="cl-constellation__node"
                :cx="node.x"
                :cy="node.y"
                :r="node.r"
                :fill="node.fill"
                :fill-opacity="node.fillOpacity"
                :stroke="node.stroke"
                :stroke-width="node.strokeWidth"
              />
              <rect
                class="cl-constellation__focus"
                :x="node.x - FOCUS_SIZE / 2"
                :y="node.y - FOCUS_SIZE / 2"
                :width="FOCUS_SIZE"
                :height="FOCUS_SIZE"
              />
            </g>
          </svg>

          <div v-if="hoveredNode" class="cl-constellation__tip" :style="tipStyle" aria-hidden="true">
            <strong class="cl-constellation__tip-title">{{ hoveredNode.title }}</strong>
            <span class="cl-constellation__tip-meta">{{ hoveredNode.eraLabel }}</span>
            <span class="cl-constellation__tip-meta">{{ hoveredNode.statusLabel }}</span>
          </div>
        </div>
      </div>

      <!-- 图例与图同屏，且与图一起待在这块夜面板里 -->
      <ul class="cl-constellation__legend" aria-label="星图图例">
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">可听性</p>
          <p class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-solid" aria-hidden="true"></span>实心 = 唱例可听
          </p>
          <p class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-half" aria-hidden="true"></span>半实 = 有词谱
          </p>
          <p class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-open" aria-hidden="true"></span>空心 = 无可交给读者的音频
          </p>
        </li>
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">内容完整度</p>
          <p class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-large is-open" aria-hidden="true"></span>半径 6px = 有专属插画
          </p>
          <p class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-small is-open" aria-hidden="true"></span>半径 4px = 仅书目
          </p>
        </li>
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">专题</p>
          <p v-for="specialty in specialtyLegend" :key="specialty.id" class="cl-constellation__legend-item">
            <span
              class="cl-constellation__legend-swatch"
              :style="{ background: specialty.color }"
              aria-hidden="true"
            ></span>{{ specialty.name }}
          </p>
        </li>
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">年代</p>
          <p v-for="segment in model.segments" :key="`${segment.id}-legend`" class="cl-constellation__legend-item">
            <template v-if="segment.id === 'gap'">1949—1999 尚未采集（{{ segment.count }} 首）</template>
            <template v-else>{{ segment.label }}（{{ segment.count }} 首）</template>
          </p>
          <p class="cl-constellation__legend-item is-note">纵向位置仅用于排布，不代表含义</p>
        </li>
      </ul>
    </div>

    <!-- 窄屏不渲染星图，改分段列表 -->
    <ul class="cl-constellation__segments">
      <li v-for="segment in model.segments" :key="`${segment.id}-list`" class="cl-constellation__segment">
        <h3 class="cl-constellation__segment-title">{{ segment.label }}</h3>
        <p v-if="segment.note" class="cl-constellation__segment-note">{{ segment.note }}</p>
        <ul class="cl-constellation__segment-list">
          <li v-for="node in segment.nodes" :key="node.slug">
            <button type="button" class="cl-constellation__segment-button" @click="emit('select', node.slug)">
              {{ node.title }}
              <small>{{ node.eraLabel }} · {{ node.statusLabel }}</small>
            </button>
          </li>
        </ul>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* 规范 v1.1：这是全站唯一暗面 —— 一块墨色面板钉在纸上，
 * 不是星空背景、不是渐变深空、没有光晕、没有圆角。 */
.cl-constellation { min-width: 0; }
.cl-constellation__panel {
  padding: 20px;
  border: var(--line);
  background: var(--night-bg);
  box-shadow: var(--shadow); /* taste-skill-ignore: 与 .button / .cl-card 同一条硬投影语言。 */
}
.cl-constellation__title { margin: 0 0 2px; color: var(--night-text); font-family: var(--serif); font-size: 24px; font-weight: 900; }
.cl-constellation__caption { margin: 0 0 16px; color: var(--night-text-2); font-size: 13px; }

.cl-constellation__scroll { overflow-x: auto; }
.cl-constellation__plot { position: relative; }
.cl-constellation__svg { display: block; width: 100%; height: auto; }

.cl-constellation__zone { fill: transparent; }
.cl-constellation__zone.is-early,
.cl-constellation__zone.is-late { fill: var(--night-bg-2); }
.cl-constellation__zone.is-gap { fill: var(--night-gap); }
.cl-constellation__zone-label { fill: var(--night-text); font-family: var(--sans); font-size: 14px; font-weight: 800; }
.cl-constellation__zone-note { fill: var(--night-text-2); font-family: var(--sans); font-size: 12px; }

.cl-constellation__hit { fill: transparent; }
.cl-constellation__node { pointer-events: none; }
.cl-constellation__point { cursor: pointer; }
.cl-constellation__focus {
  fill: none;
  stroke: var(--night-focus);
  stroke-width: 2;
  opacity: 0;
  pointer-events: none;
}
.cl-constellation__point:focus-visible { outline: none; }
.cl-constellation__point:focus-visible .cl-constellation__focus { opacity: 1; }

.cl-constellation__tip {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 1px;
  max-width: 240px;
  padding: 7px 11px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  box-shadow: 4px 4px 0 var(--ink);
  translate: -50% calc(-100% - 14px);
  pointer-events: none;
}
.cl-constellation__tip-title { font-family: var(--serif); font-size: 16px; font-weight: 900; line-height: 1.35; }
.cl-constellation__tip-meta { font-size: 12px; font-weight: 800; color: var(--ink-soft); }

.cl-constellation__legend {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 14px 22px;
  margin: 16px 0 0;
  padding: 14px 0 0;
  border-top: 1px solid var(--night-line);
  list-style: none;
}
.cl-constellation__legend-title { margin: 0 0 6px; color: var(--night-text-2); font-size: 13px; letter-spacing: .04em; }
.cl-constellation__legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 5px;
  color: var(--night-text);
  font-size: 14px;
}
.cl-constellation__legend-item.is-note { color: var(--night-text-2); font-size: 13px; }
.cl-constellation__legend-dot { display: inline-block; flex: 0 0 auto; border-radius: 50%; background: currentColor; }
.cl-constellation__legend-dot.is-solid { width: 12px; height: 12px; background: var(--night-text); }
.cl-constellation__legend-dot.is-half {
  width: 12px;
  height: 12px;
  background: rgba(232, 226, 210, .45);
  box-shadow: inset 0 0 0 2px var(--night-text);
}
.cl-constellation__legend-dot.is-open { background: none; box-shadow: inset 0 0 0 2px var(--night-text); }
.cl-constellation__legend-dot.is-large { width: 12px; height: 12px; }
.cl-constellation__legend-dot.is-small { width: 8px; height: 8px; }
.cl-constellation__legend-swatch { display: inline-block; flex: 0 0 auto; width: 16px; height: 16px; }

/* 窄屏改分段列表，不渲染星图 */
.cl-constellation__segments { display: none; margin: 0; padding: 0; list-style: none; }
.cl-constellation__segment { margin-bottom: 18px; }
.cl-constellation__segment-title { margin: 0 0 2px; font-family: var(--serif); font-size: 19px; }
.cl-constellation__segment-note { margin: 0 0 8px; color: var(--ink-soft); font-size: 13px; }
.cl-constellation__segment-list { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.cl-constellation__segment-button {
  width: 100%;
  min-height: 44px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 12px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  box-shadow: 3px 3px 0 var(--ink);
  font: inherit;
  font-weight: 800;
  text-align: left;
}
.cl-constellation__segment-button small { color: var(--ink-soft); font-weight: 700; }

@media (min-width: 768px) and (max-width: 1199px) {
  .cl-constellation__plot { width: 1040px; }
  .cl-constellation__svg { width: 1040px; }
}
@media (max-width: 767px) {
  .cl-constellation__scroll { display: none; }
  .cl-constellation__segments { display: block; }
  .cl-constellation__panel { padding: 16px 14px; }
}
</style>
