import {
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
  type RouteRecordRaw,
} from 'vue-router'
import { DOMAIN_NAMES } from '@/api/types'
import HomeView from '@/views/HomeView.vue'
import WorksView from '@/views/WorksView.vue'
import LibraryIndexView from '@/views/LibraryIndexView.vue'
import MusicView from '@/views/MusicView.vue'
import SongMapView from '@/views/SongMapView.vue'
import AudioSourcesView from '@/views/AudioSourcesView.vue'
import CatalogView from '@/views/CatalogView.vue'
import FavoritesView from '@/views/FavoritesView.vue'
import ResearchHallView from '@/views/ResearchHallView.vue'
import SpecialtyView from '@/views/SpecialtyView.vue'
import DomainPlaceholderView from '@/views/DomainPlaceholderView.vue'
import NotFoundView from '@/views/NotFoundView.vue'
import ApiCatalogView from '@/views/ApiCatalogView.vue'
import SongView from '@/views/SongView.vue'

const domainRoutes: RouteRecordRaw[] = DOMAIN_NAMES.filter((domain) => domain !== 'catalog').map((domain) => ({
  path: `/${domain}`,
  name: `domain-${domain}`,
  component: DomainPlaceholderView,
  props: { domain },
}))

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/works', name: 'works', component: WorksView },
  { path: '/catalog', name: 'api-catalog', component: ApiCatalogView },
  { path: '/catalog/:id', name: 'api-catalog-detail', component: ApiCatalogView },
  { path: '/songs/:slug', name: 'song', component: SongView },
  { path: '/library', name: 'library', component: LibraryIndexView },
  { path: '/music', name: 'music', component: MusicView },
  { path: '/music/map', name: 'music-map', component: SongMapView },
  { path: '/music/sources', name: 'music-sources', component: AudioSourcesView },
  { path: '/music/catalog', name: 'music-catalog', component: CatalogView },
  { path: '/favorites', name: 'favorites', component: FavoritesView },
  { path: '/music/specialties/:id', name: 'specialty', component: SpecialtyView },
  { path: '/story', name: 'story', component: ResearchHallView, props: { hall: 'story' } },
  { path: '/poetry', name: 'poetry', component: ResearchHallView, props: { hall: 'poetry' } },
  ...domainRoutes,
  { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView },
]

const pageTitles: Record<string, string> = {
  works: '内部曲目与录音详情',
  library: '跨馆资料总览',
  music: '儿童音乐馆',
  'music-map': '歌曲星图',
  'music-sources': '儿歌音源链接',
  'music-catalog': '歌曲目录',
  favorites: '我的收藏',
  'api-catalog': '已发布作品',
  'api-catalog-detail': '已发布作品详情',
  story: '儿童故事馆',
  poetry: '古诗词馆',
  specialty: '音乐专题',
}

export function createAppRouter(history?: RouterHistory): Router {
  const appRouter = createRouter({
    history: history ?? createWebHistory(import.meta.env.BASE_URL),
    routes,
    scrollBehavior(to, _from, savedPosition) {
      if (savedPosition) return savedPosition
      if (to.hash) return { el: to.hash, top: 104 }
      return { top: 0 }
    },
  })
  appRouter.afterEach((to) => {
    const title = pageTitles[String(to.name)]
    if (title) document.title = `${title}｜童年书房`
  })
  return appRouter
}

export const router = createAppRouter()
