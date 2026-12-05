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
}

const props = withDefaults(defineProps<{
  songs: StarSong[]
  /** specialtyId -> 色值；未给出的专题走内置的 8 色 fallback */
  specialtyColors?: Record<string, string>
}>(), {
  specialtyColors: () => ({}),
})

const emit = defineEmits<{ (e: 'select', slug: string): void }>()

/* ---- 固定坐标轴范围：X 轴是年代，Y 轴没有语义 ---- */
const YEAR_MIN = 1895
const YEAR_MAX = 2020
const GAP_START = 1949
const GAP_END = 1999

const VIEW_W = 1000
const VIEW_H = 560
const PAD_LEFT = 58
const PAD_RIGHT = 26
const PAD_TOP = 26
const PAD_BOTTOM = 48
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM

/** 黄金角 137.508° / 360°，逐点旋转后取小数部分即可得到低差异序列。 */
const GOLDEN_STEP = 137.508 / 360

/** 点径编码素材丰富度（直径 9 / 7 / 5 px）。 */
const RADIUS_BY_STATUS: Record<StarStatus, number> = { audible: 4.5, scored: 3.5, catalog: 2.5 }
/** 年代不详的点用更小点径，避免和已有年代的点混淆。 */
const UNKNOWN_YEAR_RADIUS = 1.5

const STATUS_LABELS: Record<StarStatus, string> = {
  audible: '可听',
  scored: '有词谱',
  catalog: '仅目录',
}

/** 8 个专题的 fallback 色相，与 tokens.css 的调色板一致。 */
const FALLBACK_SPECIALTY_COLORS: Record<string, string> = {
  childhood: '#e64a38',
  nature: '#739348',
  play: '#f1bd32',
  lullaby: '#2858b8',
  classical: '#8b5e3c',
  world: '#2f7d78',
  forgotten: '#6b4f9c',
  original: '#b23a5c',
}
const SPARE_HUES = ['#e64a38', '#739348', '#f1bd32', '#2858b8', '#8b5e3c', '#2f7d78', '#6b4f9c', '#b23a5c']

const ERA_PATTERN = /(\d{4})\s*[—–\-~至]\s*(\d{4})/
const YEAR_TICKS = [1900, 1920, 1940, 1960, 1980, 2000, 2020]

interface EraRange {
  start: number
  end: number
  text: string
}

interface ResolvedPoint {
  slug: string
  title: string
  x: number
  y: number
  r: number
  hitR: number
  fill: string
  stroke: string
  strokeWidth: number
  color: string
  filled: boolean
  eraLabel: string
  statusLabel: string
  label: string
}

function parseEra(value?: string): EraRange | null {
  if (!value) return null
  const matched = ERA_PATTERN.exec(value)
  if (!matched) return null
  const first = Number(matched[1])
  const second = Number(matched[2])
  if (!Number.isFinite(first) || !Number.isFinite(second)) return null
  return {
    start: Math.min(first, second),
    end: Math.max(first, second),
    text: value,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function yearToX(year: number): number {
  const ratio = clamp((year - YEAR_MIN) / (YEAR_MAX - YEAR_MIN), 0, 1)
  return PAD_LEFT + ratio * PLOT_W
}

/** 专题配色：调用方给的优先，其次内置 8 色 fallback，最后从备用色相里补。 */
const colorMap = computed<Map<string, string>>(() => {
  const map = new Map<string, string>()
  const spare = [...SPARE_HUES]
  for (const song of props.songs) {
    const id = song.specialtyId
    if (!id || map.has(id)) continue
    const provided = props.specialtyColors?.[id]
    const known = FALLBACK_SPECIALTY_COLORS[id]
    map.set(id, provided || known || spare.shift() || '#4a4841')
  }
  return map
})

/**
 * 一次算完所有点的坐标、形状与配色：几百首歌也只做一遍线性扫描，
 * 模板里不再做任何计算。
 */
const points = computed<ResolvedPoint[]>(() => {
  const drafts = props.songs.map((song) => {
    const exactYear = typeof song.year === 'number' && Number.isFinite(song.year) ? song.year : null
    const era = parseEra(song.eraRange) ?? parseEra(song.eras?.[0])
    return { song, exactYear, era }
  })

  // 最后一个区间的末端：全库最晚的精确年份或卷年代终点。
  // 没有任何年代线索时才退回坐标轴右端。
  let latest: number | null = null
  for (const draft of drafts) {
    if (draft.exactYear !== null) latest = latest === null ? draft.exactYear : Math.max(latest, draft.exactYear)
    if (draft.era) latest = latest === null ? draft.era.end : Math.max(latest, draft.era.end)
  }
  const fallbackYear = latest ?? YEAR_MAX

  const placed = drafts.map((draft) => {
    const { song, exactYear, era } = draft
    if (exactYear !== null) {
      return { song, year: exactYear, precise: true, dated: true, era }
    }
    if (era) {
      // 只有卷年代：落区间中点。
      return { song, year: (era.start + era.end) / 2, precise: false, dated: true, era }
    }
    // 年代不详：落在最后一个区间的末端，点径更小。
    return { song, year: fallbackYear, precise: false, dated: false, era }
  })

  // 同年代排在一起，黄金角才能把它们的纵坐标拉开。
  const ordered = [...placed].sort((a, b) => (a.year - b.year) || a.song.slug.localeCompare(b.song.slug))

  return ordered.map((entry, index) => {
    const { song, precise, dated, era } = entry
    const fraction = (index * GOLDEN_STEP) % 1
    const y = PAD_TOP + (0.05 + 0.9 * fraction) * PLOT_H
    const radius = dated ? RADIUS_BY_STATUS[song.status] : UNKNOWN_YEAR_RADIUS
    const color = colorMap.value.get(song.specialtyId ?? '') ?? '#4a4841'
    const eraLabel = precise
      ? `${song.year} 年`
      : era
        ? era.text
        : '年代待考'
    const statusLabel = STATUS_LABELS[song.status]
    const specialtyLabel = song.specialty ? `，${song.specialty}` : ''
    return {
      slug: song.slug,
      title: song.title,
      x: yearToX(entry.year),
      y,
      r: radius,
      hitR: Math.max(radius + 5, 10),
      fill: precise ? color : 'none',
      stroke: color,
      strokeWidth: precise ? 1.5 : 2,
      color,
      filled: precise,
      eraLabel,
      statusLabel,
      label: `${song.title}，${eraLabel}${specialtyLabel}，${statusLabel}`,
    }
  })
})

const specialtyLegend = computed(() => {
  const seen = new Map<string, { name: string; color: string }>()
  for (const song of props.songs) {
    const id = song.specialtyId
    if (!id || seen.has(id)) continue
    seen.set(id, { name: song.specialty || id, color: colorMap.value.get(id) ?? '#4a4841' })
  }
  return [...seen.entries()].map(([id, item]) => ({ id, name: item.name, color: item.color }))
})

const hoveredSlug = ref<string | null>(null)
const hoveredPoint = computed(() => points.value.find((point) => point.slug === hoveredSlug.value) ?? null)
const tipStyle = computed(() => {
  const point = hoveredPoint.value
  if (!point) return {}
  return {
    left: `${(point.x / VIEW_W) * 100}%`,
    top: `${(point.y / VIEW_H) * 100}%`,
  }
})

const svgLabel = computed(() => {
  const total = points.value.length
  return `儿歌星图：横轴为 ${YEAR_MIN}—${YEAR_MAX} 年，纵轴无语义按黄金角散开，${GAP_START}—${GAP_END} 年为尚未采集的灰带，共 ${total} 首作品。`
})

const gapX = yearToX(GAP_START)
const gapWidth = yearToX(GAP_END) - gapX
const ticks = YEAR_TICKS.map((year) => ({ year, x: yearToX(year) }))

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
    <header class="cl-constellation__head">
      <h2 class="cl-constellation__title">儿歌星图 · 年代与素材</h2>
      <p class="cl-constellation__lead">
        横轴是年代，纵轴没有含义，只是为了把点散开。点越大表示素材越完整，
        实心表示有精确年份，空心表示只知道卷年代。
      </p>
    </header>

    <figure class="cl-constellation__figure">
      <div class="cl-constellation__plot">
        <svg
          class="cl-constellation__svg"
          :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
          role="img"
          :aria-label="svgLabel"
          preserveAspectRatio="xMidYMid meet"
        >
          <title>{{ svgLabel }}</title>

          <!-- 尚未采集的年代灰带 -->
          <rect
            class="cl-constellation__gap"
            :x="gapX"
            :y="PAD_TOP"
            :width="gapWidth"
            :height="PLOT_H"
          />
          <text
            class="cl-constellation__gap-label"
            :x="gapX + gapWidth / 2"
            :y="PAD_TOP + 20"
            text-anchor="middle"
          >尚未采集</text>

          <line
            class="cl-constellation__axis"
            :x1="PAD_LEFT"
            :y1="PAD_TOP + PLOT_H"
            :x2="PAD_LEFT + PLOT_W"
            :y2="PAD_TOP + PLOT_H"
          />
          <g v-for="tick in ticks" :key="tick.year">
            <line
              class="cl-constellation__tick"
              :x1="tick.x"
              :y1="PAD_TOP + PLOT_H"
              :x2="tick.x"
              :y2="PAD_TOP + PLOT_H + 6"
            />
            <text
              class="cl-constellation__tick-label"
              :x="tick.x"
              :y="PAD_TOP + PLOT_H + 24"
              text-anchor="middle"
            >{{ tick.year }}</text>
          </g>

          <g
            v-for="point in points"
            :key="point.slug"
            class="cl-constellation__point"
            role="button"
            tabindex="0"
            :aria-label="point.label"
            @click="emit('select', point.slug)"
            @keydown="onPointKeydown($event, point.slug)"
            @mouseenter="setHover(point.slug)"
            @mouseleave="setHover(null)"
            @focus="setHover(point.slug)"
            @blur="setHover(null)"
          >
            <circle class="cl-constellation__hit" :cx="point.x" :cy="point.y" :r="point.hitR" />
            <circle
              class="cl-constellation__node"
              :cx="point.x"
              :cy="point.y"
              :r="point.r"
              :fill="point.fill"
              :stroke="point.stroke"
              :stroke-width="point.strokeWidth"
            />
            <circle class="cl-constellation__ring" :cx="point.x" :cy="point.y" :r="point.r + 6" />
          </g>
        </svg>

        <div v-if="hoveredPoint" class="cl-constellation__tip" :style="tipStyle" aria-hidden="true">
          <strong class="cl-constellation__tip-title">{{ hoveredPoint.title }}</strong>
          <span class="cl-constellation__tip-meta">{{ hoveredPoint.eraLabel }}</span>
          <span class="cl-constellation__tip-meta">{{ hoveredPoint.statusLabel }}</span>
        </div>
      </div>

      <figcaption class="cl-constellation__caption">
        点径＝素材丰富度，点形＝年代精度，灰带＝尚未采集的年代。点击或按 Enter 可选中一首歌。
      </figcaption>

      <!-- 图例与图同屏，避免读者在图与说明之间来回找 -->
      <ul class="cl-constellation__legend" aria-label="星图图例">
        <li class="cl-constellation__legend-item">
          <span class="cl-constellation__legend-sizes" aria-hidden="true">
            <span class="cl-constellation__legend-dot is-audible"></span>
            <span class="cl-constellation__legend-dot is-scored"></span>
            <span class="cl-constellation__legend-dot is-catalog"></span>
          </span>
          <span class="cl-constellation__legend-text">点径：可听 9px · 有词谱 7px · 仅目录 5px</span>
        </li>
        <li class="cl-constellation__legend-item">
          <span class="cl-constellation__legend-shapes" aria-hidden="true">
            <span class="cl-constellation__legend-shape is-filled"></span>
            <span class="cl-constellation__legend-shape is-hollow"></span>
          </span>
          <span class="cl-constellation__legend-text">点形：实心＝有精确年份 · 空心＝只有卷年代</span>
        </li>
        <li class="cl-constellation__legend-item">
          <span class="cl-constellation__legend-band" aria-hidden="true"></span>
          <span class="cl-constellation__legend-text">灰带：{{ GAP_START }}—{{ GAP_END }} 尚未采集</span>
        </li>
        <li class="cl-constellation__legend-item">
          <span class="cl-constellation__legend-shapes" aria-hidden="true">
            <span class="cl-constellation__legend-shape is-unknown"></span>
          </span>
          <span class="cl-constellation__legend-text">更小的点＝年代不详，落在最晚一个区间的末端</span>
        </li>
        <li v-if="specialtyLegend.length" class="cl-constellation__legend-item is-wide">
          <span class="cl-constellation__legend-text">专题色：</span>
          <span
            v-for="specialty in specialtyLegend"
            :key="specialty.id"
            class="cl-constellation__legend-specialty"
          >
            <span
              class="cl-constellation__legend-swatch"
              :style="{ background: specialty.color }"
              aria-hidden="true"
            ></span>
            {{ specialty.name }}
          </span>
        </li>
      </ul>
    </figure>

    <p v-if="!points.length" class="cl-constellation__empty">星图还没有可落点的作品。目录登记完成的作品会按年代出现在这里。</p>
  </section>
</template>

<style scoped>
/* 纸卡包住一块深色绘图区：暗色只落在这一块面板上，全站仍是明色纸本。 */
.cl-constellation { min-width: 0; }
.cl-constellation__head { margin-bottom: 16px; }
.cl-constellation__title { margin: 0 0 6px; font-family: var(--serif); font-size: clamp(24px, 3vw, 32px); font-weight: 900; }
.cl-constellation__lead { margin: 0; max-width: 680px; color: var(--ink-soft); font-size: 15px; }

.cl-constellation__figure {
  margin: 0;
  padding: 16px 16px 14px;
  border: var(--line);
  background: var(--paper-light);
  box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 沿用原型硬阴影卡片。 */
}
.cl-constellation__plot { position: relative; background: var(--night-bg); }
.cl-constellation__svg { display: block; width: 100%; height: auto; }

.cl-constellation__gap { fill: rgba(232, 226, 210, .07); }
.cl-constellation__gap-label {
  fill: var(--night-text);
  opacity: .55;
  font-family: var(--sans);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: .1em;
}
.cl-constellation__axis { stroke: var(--night-line); stroke-width: 1.5; }
.cl-constellation__tick { stroke: var(--night-line); stroke-width: 1.5; }
.cl-constellation__tick-label {
  fill: var(--night-text);
  opacity: .7;
  font-family: var(--sans);
  font-size: 13px;
  font-weight: 700;
}

/* 命中区放大到 10px 以上，小点也能点得准；它不吃指针事件之外的视觉。 */
.cl-constellation__hit { fill: transparent; }
.cl-constellation__node { pointer-events: none; }
.cl-constellation__point { cursor: pointer; }
.cl-constellation__point:hover .cl-constellation__node { stroke: var(--night-text); }
.cl-constellation__ring {
  fill: none;
  stroke: var(--night-accent);
  stroke-width: 2.5;
  opacity: 0;
  pointer-events: none;
}
.cl-constellation__point:focus-visible { outline: none; }
.cl-constellation__point:focus-visible .cl-constellation__ring { opacity: 1; }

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

.cl-constellation__caption { margin: 12px 0 0; font-size: 13px; color: var(--ink-soft); }

.cl-constellation__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  margin: 12px 0 0;
  padding: 12px 14px;
  border: 2px solid var(--ink);
  background: var(--paper);
  list-style: none;
}
.cl-constellation__legend-item { display: flex; align-items: center; gap: 9px; font-size: 13px; }
.cl-constellation__legend-item.is-wide { flex-basis: 100%; flex-wrap: wrap; }
.cl-constellation__legend-text { font-weight: 800; color: var(--ink-soft); }
.cl-constellation__legend-sizes { display: inline-flex; align-items: flex-end; gap: 5px; }
.cl-constellation__legend-dot { display: inline-block; border-radius: 50%; background: var(--ink); }
.cl-constellation__legend-dot.is-audible { width: 9px; height: 9px; }
.cl-constellation__legend-dot.is-scored { width: 7px; height: 7px; }
.cl-constellation__legend-dot.is-catalog { width: 5px; height: 5px; }
.cl-constellation__legend-shapes { display: inline-flex; align-items: center; gap: 5px; }
.cl-constellation__legend-shape { display: inline-block; width: 11px; height: 11px; border-radius: 50%; }
.cl-constellation__legend-shape.is-filled { background: var(--ink); }
.cl-constellation__legend-shape.is-hollow { border: 2px solid var(--ink); background: transparent; }
.cl-constellation__legend-shape.is-unknown { width: 7px; height: 7px; border: 2px solid var(--ink); background: transparent; }
.cl-constellation__legend-band {
  display: inline-block;
  width: 26px;
  height: 13px;
  border: 1px solid var(--ink);
  background: repeating-linear-gradient(45deg, rgba(25, 25, 23, .18) 0 3px, transparent 3px 6px);
}
.cl-constellation__legend-specialty { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 800; }
.cl-constellation__legend-swatch { display: inline-block; width: 12px; height: 12px; border: 2px solid var(--ink); }

.cl-constellation__empty {
  margin: 14px 0 0;
  padding: 24px;
  border: 2px dashed var(--ink);
  background: var(--paper-light);
  font-size: 15px;
  color: var(--ink-soft);
}

@media (max-width: 640px) {
  .cl-constellation__figure { padding: 12px 12px 12px; }
  .cl-constellation__legend { gap: 8px 14px; padding: 10px 11px; }
  .cl-constellation__legend-item { font-size: 12px; }
}
</style>
