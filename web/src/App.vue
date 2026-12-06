<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ClAudioPlayer from '@/components/ClAudioPlayer.vue'
import ClCommandPalette, { type PaletteItem } from '@/components/ClCommandPalette.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { readerSongs } from '@/research/readerSongs'
import { specialtyDefinitions } from '@/research/specialties'

const route = useRoute()
const router = useRouter()
const {
  selectedTrack,
  playlistPosition,
  playlistLength,
  nextTrack,
  previousTrack,
  closePlayer,
} = useAudioPlayer()
const mobileOpen = ref(false)
const isResearchHall = computed(() => ['story', 'poetry'].includes(String(route.name)))

interface NavItem { label: string; to: string }
interface NavGroup { id: string; title: string; items: NavItem[] }

// The header names what you can do here, not what pages exist. Three groups by
// action - sing, read, wander - so every entry is a kind of content instead of
// a role word like "总览" or "已发布". The empty published-works page is left
// out of the nav on purpose; it stays as a route for the internal gate checks.
//
// 「去原站听」不在导航里 —— 它是给「这首歌我们还没收录，但别处有」的那条
// 备选路，摆在导航里会让人以为本站没有别的歌。入口在命令面板和卡片里。
const navGroups: NavGroup[] = [
  {
    id: 'sing',
    title: '歌',
    items: [
      { label: '歌曲目录', to: '/music/catalog' },
      { label: '我的收藏', to: '/favorites' },
    ],
  },
  {
    id: 'read',
    title: '读',
    items: [
      { label: '故事', to: '/story' },
      { label: '诗词', to: '/poetry' },
    ],
  },
  {
    id: 'wander',
    title: '逛',
    items: [
      { label: '主题', to: '/music' },
      { label: '歌曲星图', to: '/music/map' },
    ],
  },
]
const archiveNav = { label: '研究资源库', to: '/research.html' }

/* ---- 全局命令面板（⌘K / Ctrl+K）---- */

/**
 * 快捷键挂在布局层，不挂在面板里 —— 面板只管渲染与交互。
 * 这样别处想接一个命令面板，也不会被迫带着一个全局监听器走。
 */
const paletteOpen = ref(false)
const isMac = computed(
  () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
)
const shortcutHint = computed(() => (isMac.value ? '⌘K' : 'Ctrl K'))

/**
 * 命令面板里的歌名用**读者层**的名字 —— 读者层已经把「（闽南及南方地区异文）」
 * 这类策展用的限定词去掉了，搜索框里当然也不该再出现。
 */
const specialtyName = (id?: string): string | undefined =>
  (id ? specialtyDefinitions.find((item) => item.id === id)?.name : undefined)

const paletteItems = computed<PaletteItem[]>(() => [
  {
    id: 'dest-catalog',
    title: '歌曲目录',
    subtitle: '现在就能听的歌',
    group: '去处',
    to: '/music/catalog',
    keywords: ['目录', '歌曲', 'catalog'],
    alwaysVisible: true,
  },
  {
    id: 'dest-favorites',
    title: '我的收藏',
    subtitle: '你收起来的那些歌',
    group: '去处',
    to: '/favorites',
    keywords: ['收藏', '喜欢', 'favorite'],
    alwaysVisible: true,
  },
  {
    id: 'dest-map',
    title: '儿歌星图',
    subtitle: '按年代排开的一张图',
    group: '去处',
    to: '/music/map',
    keywords: ['星图', '地图', '年代', 'map'],
    alwaysVisible: true,
  },
  ...readerSongs.map((song) => ({
    id: song.slug,
    title: song.title,
    subtitle: specialtyName(song.specialtyId) ?? song.region ?? song.type,
    group: '歌曲',
    to: `/songs/${song.slug}`,
    keywords: [song.region, song.type, song.era].filter((word): word is string => Boolean(word)),
  })),
])

function onGlobalKeydown(event: KeyboardEvent): void {
  if (event.key.toLowerCase() !== 'k') return
  if (!event.metaKey && !event.ctrlKey) return
  event.preventDefault()
  paletteOpen.value = true
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))

function onPaletteSelect(item: PaletteItem, query: string): void {
  paletteOpen.value = false
  // 音源线索页把查询词一起带过去：站点内跳转不会重新触发那一页的
  // onMounted，那边改成跟着 route.query 走，所以这里必须给 query。
  if (item.id === 'dest-sources') {
    void router.push({ path: '/music/sources', query: query ? { q: query } : {} })
    return
  }
  if (item.to) void router.push(item.to)
}

watch(() => route.fullPath, () => { mobileOpen.value = false })
</script>

<template>
  <div class="app-shell">
    <header class="site-header">
      <div class="shell header-inner">
        <RouterLink class="brand" to="/" aria-label="返回童年书房首页">童年书房 <small>CHILDHOOD<br>LIBRARY</small></RouterLink>
        <nav class="desktop-nav" aria-label="主导航">
          <span v-for="group in navGroups" :key="group.id" class="nav-group">
            <span class="nav-group__title">{{ group.title }}</span>
            <RouterLink v-for="item in group.items" :key="item.to" :to="item.to">{{ item.label }}</RouterLink>
          </span>
          <span class="nav-group nav-group--archive">
            <a :href="archiveNav.to">{{ archiveNav.label }} <span aria-hidden="true">↗</span></a>
          </span>
        </nav>
        <button
          class="palette-trigger"
          type="button"
          aria-haspopup="dialog"
          :aria-label="`搜索儿歌（${shortcutHint}）`"
          @click="paletteOpen = true"
        ><span aria-hidden="true">⌕</span> 搜索 <kbd>{{ shortcutHint }}</kbd></button>
        <button
          class="menu-toggle"
          type="button"
          :aria-expanded="mobileOpen"
          aria-controls="mobile-nav"
          :aria-label="mobileOpen ? '收起导航' : '展开导航'"
          @click="mobileOpen = !mobileOpen"
          @keydown.esc="mobileOpen = false"
        ><span></span><span></span><span></span></button>
      </div>
      <nav v-if="mobileOpen" id="mobile-nav" class="shell mobile-nav" aria-label="移动端导航" @keydown.esc="mobileOpen = false">
        <RouterLink class="mobile-nav__home" to="/">书房首页</RouterLink>
        <div v-for="group in navGroups" :key="group.id" class="nav-group">
          <span class="nav-group__title">{{ group.title }}</span>
          <div class="nav-group__items">
            <RouterLink v-for="item in group.items" :key="item.to" :to="item.to">{{ item.label }}</RouterLink>
          </div>
        </div>
        <div class="nav-group nav-group--archive">
          <a :href="archiveNav.to">{{ archiveNav.label }} <span aria-hidden="true">↗</span></a>
        </div>
      </nav>
    </header>

    <main id="main-content">
      <RouterView />
    </main>

    <footer v-if="!isResearchHall" class="site-footer">
      <div class="shell">内部研究前端 · 原型页面保留在 <code>design-demos/</code>；录音与权利状态以各条目说明为准。</div>
    </footer>

    <ClAudioPlayer
      :track="selectedTrack"
      :playlist-position="playlistPosition"
      :playlist-length="playlistLength"
      @next="nextTrack"
      @previous="previousTrack"
      @close="closePlayer"
    />

    <ClCommandPalette
      :open="paletteOpen"
      :items="paletteItems"
      @close="paletteOpen = false"
      @select="onPaletteSelect"
    />
  </div>
</template>

<style scoped>
.app-shell { display: flex; flex-direction: column; min-height: 100svh; }
.site-header { position: sticky; z-index: 30; top: 0; border-bottom: var(--line); background-color: var(--paper); background-image: radial-gradient(circle, rgba(25, 25, 23, 0.16) 0.8px, transparent 0.9px); /* taste-skill-ignore: 保留原型页头纸纹。 */ background-size: 9px 9px; }
.header-inner { min-height: 80px; display: flex; align-items: center; gap: 22px; padding-block: 10px; }
.brand { display: inline-flex; align-items: center; min-height: 48px; margin-right: auto; text-decoration: none; font-family: var(--serif); font-size: 24px; font-weight: 900; letter-spacing: 0.08em; white-space: nowrap; }
.brand small { margin-left: 11px; padding-left: 11px; border-left: 2px solid var(--ink); font-family: var(--sans); font-size: 11px; font-weight: 700; line-height: 1.25; letter-spacing: 0.08em; }
.desktop-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; }
/* Desktop: the groups read as three blocks separated by a rule, so a visitor
   sees "sing, read, wander" instead of one flat list. */
.desktop-nav .nav-group { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 2px; }
.desktop-nav .nav-group + .nav-group { margin-left: 12px; padding-left: 12px; border-left: 2px solid var(--ink); }
.desktop-nav .nav-group__title { margin-right: 4px; font-family: var(--serif); font-size: 13px; font-weight: 900; letter-spacing: .08em; color: var(--ink-soft); }
.desktop-nav a, .mobile-nav a { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 11px; text-decoration: none; font-size: 15px; font-weight: 800; }
.desktop-nav a:hover, .desktop-nav a.router-link-active, .mobile-nav a.router-link-active { text-decoration: underline 3px var(--red); text-underline-offset: 6px; }
.menu-toggle { display: none; width: 48px; height: 48px; padding: 11px; border: var(--line); background: var(--yellow); box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 保留原型移动菜单按钮硬阴影。 */ }
/* 命令面板的入口：⌘K 谁也猜不到，所以页头给一个看得见的按钮。 */
.palette-trigger { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 6px 11px; border: 2px solid var(--ink); background: var(--paper-light); box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 与移动菜单按钮同一条硬投影语言。 */ font: inherit; font-size: 14px; font-weight: 900; white-space: nowrap; }
.palette-trigger:hover { translate: -1px -1px; box-shadow: 4px 4px 0 var(--ink); }
.palette-trigger kbd { padding: 1px 5px; border: 1px solid var(--ink); background: var(--paper); font-family: var(--sans); font-size: 11px; font-weight: 900; }
.menu-toggle span { display: block; width: 100%; height: 2px; margin: 4px 0; background: var(--ink); }
/* Mobile: the menu is a directory, not a link dump. Each group gets a label
   and a two-column card grid, so eight destinations take four rows instead of
   eight dashed lines. */
.mobile-nav { padding: 14px 0 24px; border-top: 2px solid var(--ink); }
.mobile-nav__home { display: flex; align-items: center; width: 100%; min-height: 50px; margin-bottom: 18px; padding: 8px 14px; border: 2px solid var(--ink); background: var(--yellow); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型移动菜单硬阴影。 */ font-size: 16px; font-weight: 900; }
.mobile-nav .nav-group + .nav-group { margin-top: 18px; }
.nav-group__title { display: block; margin-bottom: 9px; font-size: 12px; font-weight: 900; letter-spacing: .16em; color: var(--ink-soft); }
.nav-group__items { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
.mobile-nav .nav-group__items a, .mobile-nav .nav-group--archive a { display: flex; align-items: center; width: 100%; min-height: 48px; padding: 8px 12px; border: 2px solid var(--ink); background: var(--paper-light); box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 移动导航入口改用纸片卡硬阴影。 */ font-size: 15px; font-weight: 800; }
.mobile-nav .nav-group--archive { margin-top: 18px; }
.mobile-nav .nav-group--archive a { width: 100%; }
main { flex: 1; }
.site-footer { padding-block: 22px; border-top: var(--line); font-size: 13px; }
.site-footer code { padding: 1px 5px; background: rgba(25, 25, 23, 0.08); }
@media (max-width: 1080px) { .desktop-nav a { padding-inline: 8px; font-size: 14px; } }
@media (max-width: 900px) { .desktop-nav { display: none; } .menu-toggle { display: block; } .header-inner { gap: 12px; } }
@media (max-width: 560px) { .palette-trigger kbd { display: none; } .palette-trigger { padding-inline: 9px; } }
@media (max-width: 640px) { .header-inner, .mobile-nav { width: min(calc(100% - 32px), 1240px); } .brand { font-size: 21px; } .brand small { font-size: 9px; } }
</style>
