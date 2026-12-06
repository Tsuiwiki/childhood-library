<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import ClSongConstellation, { type StarSong } from '@/components/ClSongConstellation.vue'
import { songBySlug } from '@/research/songKnowledge'
import { publishedSongs } from '@/research/readerSongs'
import { SPECIALTY_NIGHT_COLORS, songAudibility, songAxisPlacement } from './songViewModel'

const router = useRouter()

/** 星图也是读者页面，只展示正式发布、现在能播放的歌曲。 */
const starSongs = computed<StarSong[]>(() =>
  publishedSongs.flatMap((readerSong) => {
    const song = songBySlug(readerSong.slug)
    if (!song) return []
    const placement = songAxisPlacement(song)
    return [{
      slug: readerSong.slug,
      title: readerSong.title,
      year: placement.year,
      // 照抄数据里的写法：「1980 年代」不能被写成「1985 年」。
      yearLabel: placement.label,
      eraRange: song.eraRanges[0],
      eras: song.eraRanges,
      specialty: song.specialties[0]?.name,
      specialtyId: song.specialties[0]?.id,
      status: songAudibility(song),
      hasCover: Boolean(readerSong.cover),
    }]
  }),
)

function openSong(slug: string): void {
  void router.push(`/songs/${slug}`)
}
</script>

<template>
  <div class="map-page">
    <section class="shell map-hero" aria-labelledby="map-title">
      <nav class="map-context" aria-label="音乐导航">
        <RouterLink to="/music">← 儿童音乐馆</RouterLink>
        <RouterLink to="/music/catalog">歌曲目录</RouterLink>
      </nav>
      <h1 id="map-title">儿歌星图</h1>
      <p>把现在能听的 {{ publishedSongs.length }} 首歌按年代排开。横向读年代，点一颗星就打开那首歌。</p>
      <p class="map-note">纵向位置只用来排布，不代表含义；颜色用来区分主题。</p>
    </section>

    <section class="shell map-plot" aria-label="儿歌星图">
      <ClSongConstellation
        :songs="starSongs"
        :specialty-colors="SPECIALTY_NIGHT_COLORS"
        @select="openSong"
      />
    </section>
  </div>
</template>

<style scoped>
.map-page { --page-width: 1280px; }
.map-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.map-hero { padding-block: 46px 26px; }
.map-hero h1 { margin: 0 0 12px; font-family: var(--serif); font-size: clamp(34px, 4vw, 52px); font-weight: 900; letter-spacing: -.02em; }
.map-hero p { max-width: 680px; margin: 0 0 10px; font-size: 16px; line-height: 1.85; }
.map-note { color: var(--ink-soft); font-size: 14px; }
.map-context { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 22px; font-size: 14px; font-weight: 800; }
.map-context a { color: var(--blue); }
/* 星图绘图区固定 1040px 宽，窄屏横向滚动，所以外层不做居中缩放。 */
.map-plot { padding-bottom: 56px; }
</style>
