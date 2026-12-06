<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'

export type StarStatus = 'audible' | 'scored' | 'catalog'

export interface StarSong {
  slug: string
  title: string
  /**
   * 落位年：确切创作年 → 年代档中点 → 卷年代中点。
   * 缺省（undefined）= 年代不详，落独立的「年代待考」轨道。
   */
  year?: number
  /**
   * 显示用的年代文字，原样用数据里的写法：「1955 年」「1980 年代」「1900—1948」。
   *
   * 这一栏不能省 —— 十年档一旦被当成确切年，界面上就会写出「1985 年」这种
   * 数据里根本没有的年份。给了它，节点旁与 tooltip 都照抄原文。
   */
  yearLabel?: string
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
const AXIS_H = 48           // 轴标签带（规范：绘图区 1040 × 544 + 48 轴标签）
const HIT_SIZE = 24         // 命中区 24×24
const RADIUS_WITH_COVER = 6 // 有专属插画
const RADIUS_BOOK_ONLY = 4  // 仅书目

/**
 * 节点最小中心距 = 30px。
 *
 * 这个数不是抄来的，是算出来的：
 *
 * 规范 v1.1 参数表里写「最小中心距 ≈36px，三段实测 43/38/36px」。那三个数
 * 是**密度**，不是实测中心距 —— 它们等于 sqrt(段面积 / 该段节点数)：
 *   1900—1948：sqrt(470×544/138) = 43.04
 *   2000—2015：sqrt(210×544/80)  = 37.79
 *   年代待考：sqrt(240×544/101)  = 35.95
 * 按「每节点摊到的面积」折算成边长，恰好是 43 / 38 / 36。
 *
 * 真按 36px 去排会怎样？拿年代待考轨道试算（宽 240px、可用宽 212px、
 * 可用高 464px、按显示口径 94 首）：
 *   30px → 7 列 × 14 行 → Δy 30.00px ✓（14×30 = 420 ≤ 464）
 *   36px → 5 列 × 19 行 → Δy = 464/19 = 24.42px ← 命中区只剩 0.42px（贴死）
 *   38px → 同 5 列 × 19 行 → 24.42px
 *   43px → 4 列 × 24 行 → Δy 19.33px ✗ 命中区重叠
 * 所以 36px 的问题不是「立刻重叠」，而是**贴死**：24×24 的命中区只剩
 * 0.42px 余量，手指点不准；而且这一段会掉到 5 列，跟其余三段的
 * 7 / 14 / 7 列不齐。
 *
 * 30px 是「命中区留 6px 余量 + 四段列数同律」的唯一解：按显示口径实排
 * （140 / 5 / 80 / 94 首），四段 Δy 全部 = 30.00px，Δx 分别是
 * 30.29 / 30.00 / 30.57 / 31.57px。
 */
const NODE_SPACING = 30

type SegmentId = 'unknown' | 'early' | 'gap' | 'late'

/**
 * 分段：段宽固定，点距自适应。
 * 年代待考是独立轨道（规范 v1.1 L260-261「位置不代表年代」），不是「落最后一个区间末端」。
 *
 * 副标题按规范 v1.3 §02 的口径写成「尚未成卷 · 5 首」「140 首」这种带数量的
 * 样子 —— 段宽与节点数都会随数据变，写死数字就会变成一句假话。
 */
const SEGMENT_DEFS: { id: SegmentId; label: string; note: (count: number) => string; width: number }[] = [
  { id: 'unknown', label: '年代待考', note: (count) => `位置不代表年代 · ${count} 首`, width: 240 },
  { id: 'early', label: '1900—1948', note: (count) => `${count} 首`, width: 470 },
  { id: 'gap', label: '1949—1999', note: (count) => `尚未成卷 · ${count} 首`, width: 88 },
  { id: 'late', label: '2000—2015', note: (count) => `${count} 首`, width: 242 },
]

/**
 * 三种可听性的文字。
 *
 * 星图喂的是全量，第三格 = 「暂时听不到」的那些（既没有唱例录音，也还没有
 * 可交给读者的音频线索）。**不叫「仅目录」** —— 那个词只在书目卡 / 藏书签
 * 语境里成立；封面墙那一侧同一个桶叫「待采集」，两边措辞不同但都不说谎。
 */
const STATUS_LABELS: Record<StarStatus, string> = {
  audible: '可听',
  scored: '有词谱',
  catalog: '暂不可听',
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
  /** 网格坐标：列号与视觉行号（蛇形填列后按视觉位置计） */
  col: number
  row: number
}

interface Segment {
  id: SegmentId
  label: string
  /** 段副标题，已经带上这一段的节点数 */
  note: string
  x: number
  width: number
  count: number
  cols: number
  rows: number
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
  const buckets: Record<SegmentId, { order: number; year: number | null; node: Omit<Node, 'x' | 'y' | 'col' | 'row'> }[]> = {
    unknown: [],
    early: [],
    gap: [],
    late: [],
  }

  props.songs.forEach((song, order) => {
    // 落位年：父组件按显示口径给（确切年 → 年代档 → 卷年代）。缺了才退回
    // 卷年代中点，跟不上就让这一首落年代待考轨道。
    const placementYear = typeof song.year === 'number' && Number.isFinite(song.year) ? song.year : null
    const era = parseEra(song.eraRange) ?? parseEra(song.eras?.[0])
    const year = placementYear !== null ? placementYear : era ? Math.round((era.start + era.end) / 2) : null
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
    // 年代文字：父组件给了 `yearLabel` 就照抄它 —— 「1980 年代」不能被写成
    // 「1985 年」（那是十年档的中点，数据里从来没有这个年份）。
    const eraLabel = song.yearLabel?.trim()
      ? song.yearLabel.trim()
      : placementYear !== null
        ? `${placementYear} 年`
        : era
          ? era.text
          : '年代待考'
    const statusLabel = STATUS_LABELS[song.status] ?? '暂不可听'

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
        col,
        row: rowY,
      }
    })

    segments.push({ ...def, note: def.note(count), x: offset, count, cols, rows, nodes })
    offset += def.width
  }

  return { segments, counts, colorMap }
})

const counts = computed(() => model.value.counts)
const nodes = computed(() => model.value.segments.flatMap((segment) => segment.nodes))

/** 段首在全局节点数组里的下标，用来把网格坐标换算回节点下标。 */
const segmentOffsets = computed(() => {
  const offsets: number[] = []
  let running = 0
  for (const segment of model.value.segments) {
    offsets.push(running)
    running += segment.nodes.length
  }
  return offsets
})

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
  return { left: `${node.x}px`, top: `${node.y}px` }
})

/**
 * 轴标签（规范：绘图区 1040 × 544 + 48 轴标签）。
 * 1900 / 1920 / 1940 按各自在 1900—1948 段里的真实年比例落位；
 * 1949—1999 段标「未成卷」；2000 在末段左端，2020 落在整轴终点。
 */
const axisTicks = computed(() => {
  const early = model.value.segments.find((segment) => segment.id === 'early')
  const gap = model.value.segments.find((segment) => segment.id === 'gap')
  const late = model.value.segments.find((segment) => segment.id === 'late')
  const ticks: { text: string; x: number }[] = []
  if (early) {
    for (const year of [1900, 1920, 1940]) {
      ticks.push({ text: String(year), x: early.x + ZONE_PAD + ((year - 1900) / 48) * (early.width - ZONE_PAD * 2) })
    }
  }
  if (gap) ticks.push({ text: '未成卷', x: gap.x + gap.width / 2 })
  if (late) {
    ticks.push({ text: '2000', x: late.x + ZONE_PAD })
    ticks.push({ text: '2020', x: PLOT_W })
  }
  return ticks
})

/* ---- 键盘导航：漫游 tabindex（roving tabindex），不用 aria-activedescendant ---- */
const listId = useId()
const listEl = ref<HTMLElement | null>(null)
const activeIndex = ref(0)

function optionId(slug: string): string {
  return `${listId}-${slug}`
}

/** 网格坐标 -> 全局节点下标；蛇形填列后奇数列上下翻转。 */
function nodeIndexAt(segmentIndex: number, col: number, row: number): number | null {
  const segment = model.value.segments[segmentIndex]
  if (!segment || !segment.rows) return null
  if (col < 0 || row < 0 || row >= segment.rows) return null
  const base = col * segment.rows
  if (base >= segment.count) return null
  // 最后一列可能不满，得先看这一列实际有几个节点。
  const length = Math.min(segment.rows, segment.count - base)
  const within = col % 2 === 0 ? row : segment.rows - 1 - row
  if (within < 0 || within >= length) return null
  return segmentOffsets.value[segmentIndex] + base + within
}

/** 找到节点所在的段下标。 */
function segmentIndexOf(nodeIndex: number): number {
  const offsets = segmentOffsets.value
  for (let i = offsets.length - 1; i >= 0; i -= 1) {
    if (nodeIndex >= offsets[i]) return i
  }
  return 0
}

function moveTo(nextIndex: number | null): void {
  if (nextIndex === null || nextIndex < 0 || nextIndex >= nodes.value.length) return
  activeIndex.value = nextIndex
  const list = listEl.value
  const option = list?.children[nextIndex] as HTMLElement | undefined
  option?.focus()
}

function onKeydown(event: KeyboardEvent, nodeIndex: number): void {
  const node = nodes.value[nodeIndex]
  if (!node) return
  const segmentIndex = segmentIndexOf(nodeIndex)
  const segment = model.value.segments[segmentIndex]
  if (!segment) return

  switch (event.key) {
    case 'ArrowRight':
      event.preventDefault()
      moveTo(nodeIndexAt(segmentIndex, node.col + 1, node.row))
      break
    case 'ArrowLeft':
      event.preventDefault()
      moveTo(nodeIndexAt(segmentIndex, node.col - 1, node.row))
      break
    case 'ArrowDown':
      event.preventDefault()
      moveTo(nodeIndexAt(segmentIndex, node.col, node.row + 1))
      break
    case 'ArrowUp':
      event.preventDefault()
      moveTo(nodeIndexAt(segmentIndex, node.col, node.row - 1))
      break
    case 'Home':
      event.preventDefault()
      moveTo(segmentOffsets.value[segmentIndex])
      break
    case 'End':
      event.preventDefault()
      moveTo(segmentOffsets.value[segmentIndex] + segment.nodes.length - 1)
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      activeIndex.value = nodeIndex
      emit('select', node.slug)
      break
    default:
      break
  }
}

function select(nodeIndex: number): void {
  const node = nodes.value[nodeIndex]
  if (!node) return
  activeIndex.value = nodeIndex
  emit('select', node.slug)
}

function setHover(slug: string | null): void {
  hoveredSlug.value = slug
}

// 数据换了以后，当前项不能越界。
watch(
  () => nodes.value.length,
  (length) => {
    if (activeIndex.value >= length) activeIndex.value = 0
  },
)
</script>

<template>
  <section class="cl-constellation" aria-label="儿歌星图">
    <div class="cl-constellation__panel">
      <h2 class="cl-constellation__title">儿歌星图</h2>
      <p class="cl-constellation__caption">
        共 {{ counts.total }} 首 · {{ counts.total }} 个节点 ·
        可听 {{ counts.audible }} 首<template v-if="counts.scored"> · 有词谱 {{ counts.scored }} 首</template><template v-if="counts.catalog"> · 暂不可听 {{ counts.catalog }} 首</template>
      </p>

      <div class="cl-constellation__scroll">
        <div class="cl-constellation__plot">
          <!-- 装饰层：分区底色与段名。信息由下面的 listbox 与图例承担，这里对 AT 隐藏。 -->
          <svg
            class="cl-constellation__svg"
            :viewBox="`0 0 ${PLOT_W} ${PLOT_H}`"
            aria-hidden="true"
            focusable="false"
            preserveAspectRatio="xMidYMid meet"
          >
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
              y="22"
            >{{ segment.label }}</text>
            <text
              v-for="segment in model.segments"
              :key="`${segment.id}-note`"
              class="cl-constellation__zone-note"
              :x="segment.x + ZONE_PAD"
              y="40"
            >{{ segment.note }}</text>
          </svg>

          <!-- 节点本体：HTML 承载，漫游 tabindex；当前项用 aria-selected 标记，
               不用「活动后代」指向法（aria-activedescendant）。 -->
          <ul
            ref="listEl"
            class="cl-constellation__nodes"
            role="listbox"
            :style="{ '--hit-size': `${HIT_SIZE}px` }"
            :aria-label="`星图节点，共 ${counts.total} 首`"
          >
            <li
              v-for="(node, index) in nodes"
              :key="node.slug"
              class="cl-constellation__option"
              role="option"
              :id="optionId(node.slug)"
              :aria-label="node.label"
              :aria-selected="index === activeIndex"
              :tabindex="index === activeIndex ? 0 : -1"
              :style="{
                left: `${node.x}px`,
                top: `${node.y}px`,
                '--dot-size': `${node.r * 2 + node.strokeWidth}px`,
                '--dot-fill-size': `${node.r * 2}px`,
                '--dot-fill': node.fill,
                '--dot-opacity': node.fillOpacity ?? 1,
                '--dot-stroke': node.stroke,
                '--dot-stroke-width': `${node.strokeWidth}px`,
              }"
              @click="select(index)"
              @keydown="onKeydown($event, index)"
              @mouseenter="setHover(node.slug)"
              @mouseleave="setHover(null)"
              @focus="activeIndex = index"
            >
              <span class="cl-constellation__dot" aria-hidden="true">
                <span class="cl-constellation__dot-fill"></span>
              </span>
            </li>
          </ul>

          <div v-if="hoveredNode" class="cl-constellation__tip" :style="tipStyle" aria-hidden="true">
            <strong class="cl-constellation__tip-title">{{ hoveredNode.title }}</strong>
            <span class="cl-constellation__tip-meta">{{ hoveredNode.eraLabel }}</span>
            <span class="cl-constellation__tip-meta">{{ hoveredNode.statusLabel }}</span>
          </div>
        </div>

        <!-- 轴标签带：绘图区 1040×544 之外另加 48px -->
        <div class="cl-constellation__axis" :style="{ height: `${AXIS_H}px` }">
          <span
            v-for="tick in axisTicks"
            :key="tick.text"
            class="cl-constellation__tick"
            :style="{ left: `${tick.x}px` }"
          >{{ tick.text }}</span>
        </div>
      </div>

      <!-- 图例与图同屏，且与图一起待在这块夜面板里 -->
      <ul class="cl-constellation__legend" aria-label="星图图例">
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">可听性</p>
          <p v-if="counts.audible" class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-solid" aria-hidden="true"></span>实心 = 现在能听
          </p>
          <p v-if="counts.scored" class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-half" aria-hidden="true"></span>半实 = 有词谱
          </p>
          <p v-if="counts.catalog" class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-open" aria-hidden="true"></span>空心 = 暂不可听
          </p>
        </li>
        <li class="cl-constellation__legend-group">
          <p class="cl-constellation__legend-title">封面</p>
          <p v-if="counts.withCover" class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-large is-open" aria-hidden="true"></span>大节点 = 有封面
          </p>
          <p v-if="counts.withCover < counts.total" class="cl-constellation__legend-item">
            <span class="cl-constellation__legend-dot is-small is-open" aria-hidden="true"></span>小节点 = 无封面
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
            <template v-if="segment.id === 'gap'">1949—1999 尚未成卷（{{ segment.count }} 首）</template>
            <template v-else>{{ segment.label }}（{{ segment.count }} 首）</template>
          </p>
          <p class="cl-constellation__legend-item is-note">纵向位置仅用于排布，不代表含义</p>
        </li>      </ul>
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

/* 绘图区固定 1040×544（+48 轴标签），不缩放 —— 这样 SVG 用户单位与 CSS px 一一对应，
 * 节点半径 6/4px、描边 2px、命中区 24×24 才是规范里的真实数值。 */
.cl-constellation__plot { position: relative; width: 1040px; height: 544px; }
.cl-constellation__svg { position: absolute; inset: 0; display: block; width: 1040px; height: 544px; }

.cl-constellation__zone { fill: transparent; }
.cl-constellation__zone.is-early,
.cl-constellation__zone.is-late { fill: var(--night-bg-2); }
.cl-constellation__zone.is-gap { fill: var(--night-gap); }
.cl-constellation__zone-label { fill: var(--night-text); font-family: var(--sans); font-size: 14px; font-weight: 800; }
.cl-constellation__zone-note { fill: var(--night-text-2); font-family: var(--sans); font-size: 12px; }

/* 节点：HTML 承载，命中区 24×24 居中在节点上 */
.cl-constellation__nodes { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; }
.cl-constellation__option {
  position: absolute;
  display: block;
  width: var(--hit-size, 24px);
  height: var(--hit-size, 24px);
  margin: 0;
  translate: -50% -50%;
  cursor: pointer;
}
.cl-constellation__option:focus { outline: none; }
.cl-constellation__option:focus-visible {
  outline: 2px solid var(--night-focus);
  outline-offset: 2px;
}
.cl-constellation__dot {
  position: absolute;
  left: 50%;
  top: 50%;
  display: block;
  width: var(--dot-size);
  height: var(--dot-size);
  translate: -50% -50%;
  border: var(--dot-stroke-width) solid var(--dot-stroke);
  border-radius: 50%;
  box-sizing: border-box;
}
.cl-constellation__dot-fill {
  position: absolute;
  left: 50%;
  top: 50%;
  display: block;
  width: var(--dot-fill-size);
  height: var(--dot-fill-size);
  translate: -50% -50%;
  border-radius: 50%;
  background: var(--dot-fill);
  opacity: var(--dot-opacity);
}

/* 轴标签带 */
.cl-constellation__axis { position: relative; width: 1040px; }
.cl-constellation__tick {
  position: absolute;
  top: 6px;
  translate: -50% 0;
  color: var(--night-text-2);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.cl-constellation__tick:first-child { translate: 0 0; }
.cl-constellation__tick:last-child { translate: -100% 0; }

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
  background: color-mix(in srgb, currentColor 45%, transparent);
  box-shadow: inset 0 0 0 2px currentColor;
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

@media (max-width: 767px) {
  .cl-constellation__scroll { display: none; }
  .cl-constellation__segments { display: block; }
  .cl-constellation__panel { padding: 16px 14px; }
}
</style>
