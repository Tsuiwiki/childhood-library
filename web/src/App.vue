<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ClAudioPlayer from '@/components/ClAudioPlayer.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'

const route = useRoute()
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
const navGroups: NavGroup[] = [
  {
    id: 'sing',
    title: '歌',
    items: [
      { label: '童谣目录', to: '/music/catalog' },
      { label: '听歌', to: '/works' },
      { label: '音源线索', to: '/music/sources' },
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
      { label: '资料', to: '/library' },
    ],
  },
]
const archiveNav = { label: '研究资源库', to: '/research.html' }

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
@media (max-width: 640px) { .header-inner, .mobile-nav { width: min(calc(100% - 32px), 1240px); } .brand { font-size: 21px; } .brand small { font-size: 9px; } }
</style>
