<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import ClSongConstellation, { type StarSong } from '@/components/ClSongConstellation.vue'
import { allSongs } from '@/research/songKnowledge'
import { SPECIALTY_NIGHT_COLORS, songAudibility, songAxisPlacement } from './songViewModel'

const router = useRouter()

/**
 * 星图的数据来自知识层的全量歌曲，一首一首排开。
 *
 * 「有专属插画」按 `song.cover` 判断 —— 也就是「这张封面文件在不在」，
 * 不按状态 id 推。星图节点半径只区分「有插画 / 仅书目」两档。
 *
 * 年代用**显示口径**（规范 v1.3 §02「年代分段判定」）：确切创作年 → 年代档
 * → 卷年代 → 年代待考轨道。所以那 5 首没有书目条目、却有确切年的歌会落在
 * 1949—1999 空档带里，而不是跟着透视表的卷年代口径一起沉到待考轨道。
 */
const starSongs = computed<StarSong[]>(() =>
  allSongs.map((song) => {
    const placement = songAxisPlacement(song)
    return {
      slug: song.slug,
      title: song.title,
      year: placement.year,
      // 照抄数据里的写法：「1980 年代」不能被写成「1985 年」。
      yearLabel: placement.label,
      eraRange: song.eraRanges[0],
      eras: song.eraRanges,
      specialty: song.specialties[0]?.name,
      specialtyId: song.specialties[0]?.id,
      status: songAudibility(song),
      hasCover: Boolean(song.cover),
    }
  }),
)

function openSong(slug: string): void {
  void router.push(`/songs/${slug}`)
}
</script>

<template>
  <div class="map-page">
    <section class="shell map-hero" aria-labelledby="map-title">
      <nav class="map-context" aria-label="音乐资料导航">
        <RouterLink to="/music">← 儿童音乐馆</RouterLink>
        <RouterLink to="/music/catalog">百年儿歌目录</RouterLink>
        <RouterLink to="/works">已有研究录音</RouterLink>
      </nav>
      <h1 id="map-title">儿歌星图</h1>
      <p>
        把目录里的每一首按年代排开：横轴是年代从早到晚，中间那条窄带是 1949—1999
        —— 那一带目录里还没成卷，但实有 5 首歌落在这里；最左边那条轨道放的是年代待考的歌。
        点节点可以打开那一首。
      </p>
      <p class="map-note">
        纵向位置只用来排布，不代表含义。节点半径分两档：有专属插画的较大，只有书目的较小；
        填色深浅表示可听性。
      </p>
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
