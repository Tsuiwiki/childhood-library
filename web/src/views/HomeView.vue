<script setup lang="ts">
import { computed } from 'vue'
import ClSongCard, { type SongCardItem } from '@/components/ClSongCard.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { useFavorites } from '@/composables/useFavorites'
import { publishedSongs, type PublishedSong } from '@/research/readerSongs'
import { hallRecords } from '@/research/library'
import { specialtyDefinitions } from '@/research/specialties'
import { readerEra, readerTrack } from './readerViewModel'

const { playTrack, selectedTrack } = useAudioPlayer()
const { isFavorite, toggleFavorite } = useFavorites()

/**
 * 首页（PRD §4.1）：名称与介绍 / 精选 / 推荐合集 / 最近播放 / 完整目录入口。
 *
 * 数据一律取 `publishedSongs` —— 音乐馆只展示**现在真的能播**的歌。
 * 没有可播放音频的、只有书目条目的、只有第三方链接的，都不出现在首页。
 */

// 精选不是手挑的清单，是从能播的歌里排出来的：有词的、耳熟能详的排前面。
// 新收进来一首能播的歌，它会自己走进这张货架，不需要改代码。
const WELL_KNOWN = [
  '让我们荡起双桨', '小燕子', '歌声与微笑', '一分钱', '读书郎', '我们的田野',
  '听妈妈讲那过去的事情', '卖报歌', '小螺号', '拔萝卜', '快乐的节日', '外婆的澎湖湾',
]

/** 精选 8 首：4 列两行，一屏看完。首页不是目录，不堆歌单。 */
const featured = computed<PublishedSong[]>(() => {
  const rank = (song: PublishedSong): number => {
    const wellKnown = WELL_KNOWN.indexOf(song.title)
    if (song.hasWords && wellKnown >= 0) return 0
    if (song.hasWords) return 1
    if (wellKnown >= 0) return 2
    return 3
  }
  return [...publishedSongs]
    .sort((a, b) => rank(a) - rank(b) || a.slug.localeCompare(b.slug))
    .slice(0, 8)
})

/**
 * 推荐合集：先拿专题当合集（PRD §4.1 允许这么起步）。
 * 只有这个专题里**有能播的歌**才摆出来 —— 空合集比少一个合集更糟。
 */
const collections = computed(() =>
  specialtyDefinitions
    .map((theme) => ({
      id: theme.id,
      no: theme.no,
      name: theme.name,
      description: theme.shortDescription,
      tone: theme.tone,
      songs: publishedSongs.filter((song) => song.specialtyGroups.includes(theme.id)),
    }))
    .filter((theme) => theme.songs.length > 0),
)

/** 一条安静的计数带：有多少首、几个合集、多少故事与诗词。不写百分比。 */
const summary = computed(() => [
  { value: publishedSongs.length, label: '首现在能听', to: '/music/catalog' },
  { value: collections.value.length, label: '个主题', to: '/music' },
  { value: hallRecords('story').length + hallRecords('poetry').length, label: '条故事与诗词', to: '/library' },
])

const readingHalls = [
  { key: 'story', name: '儿童故事馆', to: '/story', count: `${hallRecords('story').length} 条`, note: '神话、民间故事、童话与寓言，每条都标着出处与读法。' },
  { key: 'poetry', name: '古诗词馆', to: '/poetry', count: `${hallRecords('poetry').length} 条`, note: '唐诗、宋词与儿童诗词启蒙，按主题分组。' },
] as const

function cardFor(song: PublishedSong): SongCardItem {
  return {
    slug: song.slug,
    title: song.title,
    coverUrl: song.cover ? `/${song.cover}` : undefined,
    coverAlt: song.coverAlt ?? `《${song.title}》原创封面`,
    lyricLine: song.lyricLine,
    era: readerEra(song.era),
    region: song.region,
    artist: song.artist,
    duration: song.duration,
    audible: true,
    hasWords: song.hasWords,
    hasScore: song.hasScore,
  }
}

function playSong(slug: string): void {
  const track = readerTrack(slug)
  if (track) playTrack(track)
}

function isPlaying(slug: string): boolean {
  const track = readerTrack(slug)
  return Boolean(track && selectedTrack.value?.id === track.id && selectedTrack.value?.source === track.source)
}

/** 最近播放：播放器的状态是模块级的，跨页面活着，回到首页就能接着听。 */
const recent = computed(() => {
  const track = selectedTrack.value
  if (!track) return null
  const song = publishedSongs.find((item) => item.title === track.title)
  return { track, song }
})

function resumeRecent(): void {
  if (recent.value) playTrack(recent.value.track)
}
</script>

<template>
  <div class="home-page">
    <section class="shell hero" aria-labelledby="home-title">
      <span class="eyebrow"><!-- taste-skill-ignore: 保留原型旋转眉题。 -->童年音乐馆 · CHILDHOOD LIBRARY</span>
      <h1 id="home-title">把值得一听再听的儿歌，<br><span class="accent">一首一首收进来。</span></h1>
      <p class="hero-desc">这里的每一首，现在都能听。{{ publishedSongs.length }} 首经典儿歌，配着原创封面；点开歌曲页，还能看到演唱者、歌词、曲谱和歌曲来历。挑一首，先听听着。</p>
      <div class="hero-actions">
        <RouterLink class="button button-primary" to="/music/catalog">开始听歌 <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button" to="/favorites">我的收藏</RouterLink>
      </div>
    </section>

    <nav class="shell summary-strip" aria-label="音乐馆概况">
      <RouterLink v-for="item in summary" :key="item.label" :to="item.to">
        <strong>{{ item.value }}</strong><span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <section class="shell section-block featured" aria-labelledby="featured-title">
      <div class="section-heading">
        <h2 id="featured-title">精选经典</h2>
        <p>先听这 {{ featured.length }} 首。点封面进那首歌的页面 —— 词、谱、故事都在那里；点「试听」直接放。</p>
      </div>
      <div class="work-grid">
        <ClSongCard
          v-for="song in featured"
          :key="song.slug"
          :song="cardFor(song)"
          :on-play="() => playSong(song.slug)"
          :playing="isPlaying(song.slug)"
          :favorited="isFavorite(song.slug)"
          :on-toggle-favorite="() => toggleFavorite(song.slug)"
        />
      </div>
      <p class="featured-more"><RouterLink to="/music/catalog">看全部 {{ publishedSongs.length }} 首 →</RouterLink></p>
    </section>

    <section class="shell section-block collections" aria-labelledby="collections-title">
      <div class="section-heading">
        <h2 id="collections-title">按合集听</h2>
        <p>同一批歌，按主题收在一起。挑一个合集，从头听到尾。</p>
      </div>
      <div class="collection-grid">
        <RouterLink
          v-for="collection in collections"
          :key="collection.id"
          class="collection-card"
          :class="`is-${collection.tone}`"
          :to="{ path: '/works', query: { topic: collection.id } }"
        >
          <span class="collection-no">{{ collection.no }}</span>
          <span class="collection-name">{{ collection.name }}</span>
          <span class="collection-desc">{{ collection.description }}</span>
          <span class="collection-count">{{ collection.songs.length }} 首 · 去听 →</span>
        </RouterLink>
      </div>
    </section>

    <section v-if="recent" class="shell section-block recent" aria-labelledby="recent-title">
      <div class="section-heading">
        <h2 id="recent-title">最近播放</h2>
        <p>刚才听到的那首，接着放。</p>
      </div>
      <div class="recent-card">
        <div>
          <strong>{{ recent.track.title }}</strong>
          <p>{{ recent.track.fileLabel }}</p>
        </div>
        <button type="button" class="button button-primary" data-recent-resume @click="resumeRecent">
          继续听 <span aria-hidden="true">▶</span>
        </button>
      </div>
    </section>

    <section class="shell section-block reading" aria-labelledby="reading-title">
      <div class="section-heading">
        <h2 id="reading-title">读故事，读诗词</h2>
        <p>歌之外，书房还收着故事与诗词，都带出处。</p>
      </div>
      <div class="reading-grid">
        <RouterLink v-for="hall in readingHalls" :key="hall.key" class="reading-card" :class="`is-${hall.key}`" :to="hall.to">
          <span class="reading-name">{{ hall.name }}</span>
          <strong>{{ hall.count }}</strong>
          <p>{{ hall.note }}</p>
          <span class="reading-go">进入 <span aria-hidden="true">→</span></span>
        </RouterLink>
        <RouterLink class="reading-card is-catalog" to="/music/catalog">
          <span class="reading-name">完整歌曲目录</span>
          <strong>{{ publishedSongs.length }} 首</strong>
          <p>每一首都能直接放。按分类翻，或者搜歌名。</p>
          <span class="reading-go">翻目录 <span aria-hidden="true">→</span></span>
        </RouterLink>
      </div>
    </section>

    <section class="shell section-block boundary" aria-label="关于这批录音">
      <details>
        <summary>关于这些录音</summary>
        <p>这里列出的歌曲都能在线播放，录音来源在歌曲页注明。本站不提供下载，也不转卖。</p>
      </details>
    </section>
  </div>
</template>

<style scoped>
.home-page { --page-width: 1240px; }
.home-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.hero { padding-block: 50px 30px; }
.eyebrow { display: inline-block; font-size: 12px; font-weight: 900; letter-spacing: .14em; }
.hero h1 { margin: 14px 0 16px; font-family: var(--serif); font-size: clamp(38px, 5.4vw, 66px); font-weight: 900; line-height: 1.18; letter-spacing: -.03em; }
.accent { color: var(--red); }
.hero-desc { max-width: 660px; margin-bottom: 26px; font-size: 18px; line-height: 1.9; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 16px; }
/* The old four big number tiles each carried a different denominator and read as
   a status board. One quiet line says the same thing without hijacking the fold. */
.summary-strip { display: flex; flex-wrap: wrap; gap: 6px 22px; padding-block: 4px 26px; }
.summary-strip a { display: inline-flex; align-items: baseline; gap: 6px; font-size: 13px; color: var(--ink-soft); text-decoration: none; }
.summary-strip a:hover { text-decoration: underline; text-underline-offset: 4px; }
.summary-strip strong { font-family: var(--serif); font-size: 20px; font-weight: 900; color: var(--ink); }
.section-block { padding-block: 30px 20px; }
.section-heading { margin-bottom: 20px; }
.section-heading h2 { margin-bottom: 6px; font-family: var(--serif); font-size: clamp(26px, 3vw, 34px); font-weight: 900; }
.section-heading p { margin: 0; color: var(--ink-soft); font-size: 15px; }
/* 封面卡片的样式收在 `ClSongCard.vue` 一处 —— 首页、听歌页、目录页共用。 */
.work-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; }
.featured-more { margin: 18px 0 0; font-size: 14px; font-weight: 800; }
.featured-more a { min-height: 44px; display: inline-flex; align-items: center; text-underline-offset: 4px; }

/* 合集卡：一张纸，不是一块状态板 */
.collection-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.collection-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 16px 18px;
  border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent);
  background: var(--paper-light);
  box-shadow: 0 1px 0 color-mix(in srgb, var(--ink) 22%, transparent);
  text-decoration: none;
  transition: translate .16s ease, box-shadow .16s ease;
}
.collection-card:hover { translate: -2px -2px; box-shadow: 3px 3px 0 color-mix(in srgb, var(--ink) 55%, transparent); }
.collection-no { font-family: var(--serif); font-size: 13px; font-weight: 900; color: var(--ink-soft); }
.collection-name { font-family: var(--serif); font-size: 21px; font-weight: 900; }
.collection-desc { font-size: 13px; line-height: 1.6; color: var(--ink-soft); }
.collection-count { margin-top: auto; padding-top: 12px; font-size: 13px; font-weight: 900; }
.collection-card.is-red { background: #fbe3dd; }
.collection-card.is-yellow { background: #fdf1c9; }
.collection-card.is-blue { background: #dfe8fb; }
.collection-card.is-green { background: #e2ebd7; }
.collection-card.is-brown { background: #efe7da; }

/* 最近播放：只有真听过才出现，没有就不留空槽 */
.recent-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px 22px;
  padding: 16px 18px;
  border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent);
  background: var(--paper-light);
}
.recent-card strong { font-family: var(--serif); font-size: 20px; font-weight: 900; }
.recent-card p { margin: 4px 0 0; font-size: 13px; color: var(--ink-soft); }
.recent-card .button { margin-left: auto; }

.reading-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.reading-card { min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 20px 18px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); box-shadow: 0 1px 0 color-mix(in srgb, var(--ink) 22%, transparent); text-decoration: none; }
.reading-card:hover { translate: -2px -2px; }
.reading-card.is-story { background: #fbe3dd; }
.reading-card.is-poetry { background: #e2ebd7; }
.reading-card.is-catalog { background: #dfe8fb; }
.reading-name { font-family: var(--serif); font-size: 22px; font-weight: 900; }
.reading-card strong { font-size: 14px; }
.reading-card p { margin: 0; font-size: 13px; color: var(--ink-soft); line-height: 1.7; }
.reading-go { margin-top: auto; padding-top: 14px; font-size: 13px; font-weight: 900; }
.boundary { padding-bottom: 20px; }
.boundary details { max-width: 860px; font-size: 14px; }
.boundary summary { padding: 8px 0; font-weight: 900; cursor: pointer; }
.boundary p { margin: 0; padding: 4px 0 0; color: var(--ink-soft); line-height: 1.8; }
@media (max-width: 1000px) { .work-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .collection-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .reading-grid { grid-template-columns: 1fr; } }
@media (max-width: 640px) {
  .home-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .hero { padding-block: 32px 22px; }
  .hero-desc { font-size: 16px; }
  .summary-strip { gap: 4px 16px; padding-bottom: 18px; }
  .summary-strip strong { font-size: 18px; }
  .work-grid, .collection-grid { grid-template-columns: 1fr; }
}
</style>
