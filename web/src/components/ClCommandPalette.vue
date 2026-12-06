<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface PaletteItem {
  id: string
  title: string
  subtitle?: string
  /** 分组名，如「可听」「有词谱」「仅目录」 */
  group?: string
  /** 别名、地区、类型等额外检索词 */
  keywords?: string[]
  /** 目标路由，交给调用方决定如何跳转 */
  to?: string
  /**
   * 「去处」条目：不管输入了什么都在列表里。
   *
   * 这是为了「输入歌名 → 去原站找这歌」这条路：音源页入口如果被搜索词滤掉，
   * 这条路就断了。所以去处类条目只排在命中项后面，不参与过滤。
   */
  alwaysVisible?: boolean
}

const props = defineProps<{ open: boolean; items: PaletteItem[] }>()
const emit = defineEmits<{
  (e: 'close'): void
  /** 选中一条。第二个参数带上当前的查询词，调用方要跳到带搜索条件的页面时用得上。 */
  (e: 'select', item: PaletteItem, query: string): void
}>()

const query = ref('')
const activeIndex = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)

const uid = useId()
const inputId = `cl-palette-input-${uid}`
const listId = `cl-palette-list-${uid}`
const statusId = `cl-palette-status-${uid}`
const titleId = `cl-palette-title-${uid}`

/** 打开面板前的焦点所在元素，关闭时归还给调用方。 */
let returnFocus: HTMLElement | null = null

/**
 * 过滤 + 排序：标题前缀 > 标题包含 > 副标题/关键词包含，
 * 同档位保持原始顺序。
 *
 * `alwaysVisible` 的条目（「去处」）永远留在列表里，只是排在命中项后面 ——
 * 输入歌名时也要能一键跳去原站找它。
 */
const filtered = computed<PaletteItem[]>(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.items

  const hits: { item: PaletteItem; score: number; order: number }[] = []
  props.items.forEach((item, order) => {
    const title = item.title.toLowerCase()
    const subtitle = item.subtitle?.toLowerCase() ?? ''
    const keywords = (item.keywords ?? []).map((word) => word.toLowerCase())
    if (title.startsWith(keyword)) hits.push({ item, score: 0, order })
    else if (title.includes(keyword)) hits.push({ item, score: 1, order })
    else if (subtitle.includes(keyword) || keywords.some((word) => word.includes(keyword))) {
      hits.push({ item, score: 2, order })
    }
    else if (item.alwaysVisible) hits.push({ item, score: 3, order })
  })
  hits.sort((a, b) => a.score - b.score || a.order - b.order)
  return hits.map((hit) => hit.item)
})

const activeOptionId = computed(() =>
  filtered.value.length ? `${listId}-option-${activeIndex.value}` : undefined,
)

const statusText = computed(() => {
  const total = filtered.value.length
  const keyword = query.value.trim()
  return keyword ? `匹配「${keyword}」的 ${total} 条记录` : `共 ${total} 条记录`
})

watch(filtered, () => {
  activeIndex.value = 0
})

function moveActive(delta: number): void {
  const total = filtered.value.length
  if (!total) {
    activeIndex.value = 0
    return
  }
  activeIndex.value = (activeIndex.value + delta + total) % total
}

/** 焦点已经在列表里时，把焦点跟到当前高亮项上。 */
function syncActiveFocus(): void {
  const list = listEl.value
  if (!list) return
  const active = document.activeElement
  if (!active || !list.contains(active)) return
  const option = list.querySelector<HTMLElement>(`[data-option-index="${activeIndex.value}"]`)
  if (!option) return
  option.focus()
  if (typeof option.scrollIntoView === 'function') option.scrollIntoView({ block: 'nearest' })
}

function selectActive(): void {
  const item = filtered.value[activeIndex.value]
  if (item) emit('select', item, query.value.trim())
}

/** Tab 在输入框与结果列表之间来回，列表本身可聚焦。 */
function togglePaneFocus(): void {
  const list = listEl.value
  if (!list) return
  if (document.activeElement === inputEl.value) list.focus()
  else inputEl.value?.focus()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveActive(1)
    syncActiveFocus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(-1)
    syncActiveFocus()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    selectActive()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  } else if (event.key === 'Tab') {
    event.preventDefault()
    togglePaneFocus()
  }
}

async function openPalette(): Promise<void> {
  const active = document.activeElement
  returnFocus = active instanceof HTMLElement ? active : null
  query.value = ''
  activeIndex.value = 0
  document.body.classList.add('cl-palette-open')
  await nextTick()
  inputEl.value?.focus()
}

function closePalette(): void {
  document.body.classList.remove('cl-palette-open')
  const target = returnFocus
  returnFocus = null
  if (target?.isConnected) target.focus()
}

watch(() => props.open, (open) => {
  if (open) void openPalette()
  else closePalette()
})

onMounted(() => {
  if (props.open) void openPalette()
})

onBeforeUnmount(() => {
  document.body.classList.remove('cl-palette-open')
})

defineExpose({
  /** 供调用方在需要时把焦点重新拉回输入框。 */
  focusInput: () => inputEl.value?.focus(),
})
</script>

<template>
  <div v-if="open" class="cl-palette" @keydown="onKeydown">
    <div class="cl-palette__overlay" @click="emit('close')"></div>

    <div
      class="cl-palette__panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titleId"
    >
      <div class="cl-palette__head">
        <h2 :id="titleId" class="cl-palette__title">搜索儿歌</h2>
        <button type="button" class="cl-palette__close" aria-label="关闭搜索面板" @click="emit('close')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19" /></svg>
        </button>
      </div>

      <div class="cl-palette__field">
        <span class="cl-palette__field-mark" aria-hidden="true">⌕</span>
        <input
          :id="inputId"
          ref="inputEl"
          v-model="query"
          class="cl-palette__input"
          type="text"
          role="combobox"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          autofocus
          placeholder="搜索歌名、地区、专题或别名…"
          :aria-expanded="true"
          :aria-controls="listId"
          :aria-activedescendant="activeOptionId"
          :aria-describedby="statusId"
        >
      </div>

      <p :id="statusId" class="cl-palette__status" role="status" aria-live="polite">{{ statusText }}</p>

      <ul
        v-show="filtered.length > 0"
        :id="listId"
        ref="listEl"
        class="cl-palette__list"
        role="listbox"
        tabindex="0"
        :aria-label="`搜索结果，${filtered.length} 条`"
      >
        <li
          v-for="(item, index) in filtered"
          :id="`${listId}-option-${index}`"
          :key="item.id"
          class="cl-palette__option"
          role="option"
          :aria-selected="index === activeIndex"
          :data-option-index="index"
          @click="emit('select', item, query.trim())"
          @mousemove="activeIndex = index"
        >
          <span class="cl-palette__option-title">{{ item.title }}</span>
          <span v-if="item.subtitle" class="cl-palette__option-subtitle">{{ item.subtitle }}</span>
          <span v-if="item.group" class="cl-palette__option-group">{{ item.group }}</span>
          <span v-if="item.to" class="cl-palette__option-path">{{ item.to }}</span>
        </li>
      </ul>

      <div v-if="!filtered.length" class="cl-palette__empty">
        <p class="cl-palette__empty-title">没有找到匹配「{{ query.trim() }}」的条目。</p>
        <p class="cl-palette__empty-note">
          可以换一个关键词，或者前往「百年儿歌目录」查看全部登记条目——目录里有的，这里都能搜到。
        </p>
      </div>

      <p class="cl-palette__hint">↑ ↓ 移动 · Enter 打开 · Esc 关闭 · Tab 在输入框与列表之间切换</p>
    </div>
  </div>
</template>

<style scoped>
:global(body.cl-palette-open) { overflow: hidden; }
.cl-palette { position: fixed; z-index: 60; inset: 0; display: flex; align-items: flex-start; justify-content: center; padding: 12vh 16px 24px; }
.cl-palette__overlay { position: absolute; inset: 0; background: rgba(25, 25, 23, .45); }
.cl-palette__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(680px, 100%);
  max-height: calc(100dvh - 24vh);
  padding: 18px 18px 14px;
  border: var(--line);
  background: var(--paper);
  box-shadow: 9px 9px 0 var(--ink); /* taste-skill-ignore: 原型模态框硬阴影。 */
}
.cl-palette__head { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.cl-palette__title { margin: 0; font-family: var(--serif); font-size: 24px; font-weight: 900; }
.cl-palette__close {
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  box-shadow: 3px 3px 0 var(--ink);
}
.cl-palette__close svg { width: 20px; height: 20px; }

.cl-palette__field { display: flex; align-items: center; gap: 10px; padding: 0 12px; border: var(--line); background: var(--paper-light); }
.cl-palette__field-mark { font-size: 20px; line-height: 1; font-weight: 900; }
.cl-palette__input {
  width: 100%;
  min-height: 52px;
  padding: 10px 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
}
.cl-palette__input:focus { outline: none; }
.cl-palette__status { margin: 0; font-size: 13px; font-weight: 800; color: var(--ink-soft); }

.cl-palette__list {
  display: flex;
  flex-direction: column;
  max-height: min(46vh, 420px);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  list-style: none;
}
.cl-palette__option {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  padding: 11px 14px;
  cursor: pointer;
}
.cl-palette__option + .cl-palette__option { border-top: 2px dashed var(--ink); }
.cl-palette__option[aria-selected="true"] { background: var(--yellow); }
.cl-palette__option:focus-visible { outline: 3px solid var(--blue); outline-offset: -3px; }
.cl-palette__option-title { font-family: var(--serif); font-size: 19px; font-weight: 900; }
.cl-palette__option-subtitle { font-size: 13px; color: var(--ink-soft); }
.cl-palette__option-group {
  padding: 1px 8px;
  border: 2px solid var(--ink);
  background: var(--paper);
  font-size: 11px;
  font-weight: 900;
}
.cl-palette__option-path {
  margin-left: auto;
  font-family: ui-monospace, monospace; /* taste-skill-ignore: 路径按原样核对。 */
  font-size: 12px;
  color: var(--ink-soft);
}

.cl-palette__empty { padding: 22px 18px; border: 2px dashed var(--ink); background: var(--paper-light); }
.cl-palette__empty-title { margin: 0 0 6px; font-family: var(--serif); font-size: 19px; font-weight: 900; }
.cl-palette__empty-note { margin: 0; font-size: 14px; line-height: 1.7; color: var(--ink-soft); }
.cl-palette__hint { margin: 0; font-size: 12px; color: var(--ink-soft); }

@media (max-width: 640px) {
  .cl-palette { padding: 6vh 12px 16px; }
  .cl-palette__panel { max-height: calc(100dvh - 12vh); padding: 14px 14px 12px; box-shadow: 6px 6px 0 var(--ink); }
  .cl-palette__option-path { display: none; }
}
</style>
