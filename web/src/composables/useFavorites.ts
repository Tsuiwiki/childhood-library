import { computed, ref, watch } from 'vue'

/**
 * 「我的收藏」。
 *
 * 收藏只需要记住一件事：这首歌的 slug。其余信息（封面、歌名、能不能
 * 播）每次从数据层现取，这样一首歌的资料更新了，收藏里看到的也是新的。
 *
 * 持久化用 localStorage：刷新页面、关掉浏览器再打开，收藏都还在。
 * 存不进去（隐私模式、配额满）时不抛错，收藏退化成当次会话有效。
 */
const STORAGE_KEY = 'childhood-library:favorites:v1'

function readStored(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writeStored(slugs: string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slugs))
  } catch {
    // 存不进去就只留在内存里，不影响这次使用
  }
}

const slugs = ref<string[]>(readStored())

watch(slugs, (value) => writeStored(value), { deep: true })

export function useFavorites() {
  const favoriteCount = computed(() => slugs.value.length)
  const favoriteSlugs = computed(() => new Set(slugs.value))

  /**
   * 页面打开时重新读一次。
   *
   * 收藏是模块级状态，跨页面共享；重新打开收藏页、或者另一个标签页
   * 改过收藏，都要以磁盘上的为准，而不是停在内存里的旧值。
   */
  function syncFavorites(): void {
    slugs.value = readStored()
  }
  function isFavorite(slug: string): boolean {
    return slugs.value.includes(slug)
  }

  function addFavorite(slug: string): void {
    if (!isFavorite(slug)) slugs.value = [...slugs.value, slug]
  }

  function removeFavorite(slug: string): void {
    slugs.value = slugs.value.filter((item) => item !== slug)
  }

  function toggleFavorite(slug: string): void {
    if (isFavorite(slug)) removeFavorite(slug)
    else addFavorite(slug)
  }

  function clearFavorites(): void {
    slugs.value = []
  }

  return {
    favorites: slugs,
    favoriteSlugs,
    favoriteCount,
    isFavorite,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    clearFavorites,
    syncFavorites,
  }
}
