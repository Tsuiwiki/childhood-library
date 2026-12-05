<script setup lang="ts">
import { computed } from 'vue'
import ClLibraryMap from '@/components/ClLibraryMap.vue'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { audioSourceLinks } from '@/research/audioLinks'
import { catalogStats } from '@/research/catalog'
import { assetUrl, type ResearchVersion } from '@/research/samples'
import { hallRecords } from '@/research/library'
import {
  firstLyricLine,
  playableSongs,
  songEra,
  songWriterCredit,
  type SongKnowledge,
} from '@/research/songKnowledge'
import { specialtyDefinitions } from '@/research/specialties'

const { playTrack, selectedTrack } = useAudioPlayer()

// The homepage pick is generated, not hand-listed: real recordings first, then
// songs whose words we hold, then the well-known ones, then the rest. A newly
// collected recording walks into the list on its own instead of needing a
// code change.
const WELL_KNOWN = [
  '让我们荡起双桨', '小燕子', '歌声与微笑', '一分钱', '读书郎', '我们的田野',
  '听妈妈讲那过去的事情', '卖报歌', '小螺号', '拔萝卜', '快乐的节日', '外婆的澎湖湾',
]

const featured = computed<SongKnowledge[]>(() => {
  const real = playableSongs.filter((song) => Boolean(song.listening))
  const rank = (song: SongKnowledge): number => {
    const wellKnown = WELL_KNOWN.indexOf(song.title)
    if (song.lyrics?.length && wellKnown >= 0) return 0
    if (song.lyrics?.length) return 1
    if (wellKnown >= 0) return 2
    return 3
  }
  return [...real].sort((a, b) => rank(a) - rank(b) || a.slug.localeCompare(b.slug)).slice(0, 12)
})

const summary = computed(() => [
  { value: catalogStats.total, label: '首经典目录', to: '/music/catalog' },
  { value: playableSongs.length, label: '首可听', to: '/works' },
  { value: 14, label: '首带词谱', to: '/works' },
  { value: hallRecords('story').length + hallRecords('poetry').length, label: '条故事与诗词', to: '/library' },
  { value: audioSourceLinks.length, label: '条音源线索', to: '/music/sources' },
])

const readingHalls = [
  { key: 'story', name: '儿童故事馆', to: '/story', count: `${hallRecords('story').length} 条`, note: '神话、民间故事、童话与寓言，每条都标着出处与读法。' },
  { key: 'poetry', name: '古诗词馆', to: '/poetry', count: `${hallRecords('poetry').length} 条`, note: '唐诗、宋词与儿童诗词启蒙，按主题分组。' },
] as const

function listen(version: ResearchVersion, song: SongKnowledge): void {
  const sample = song.recording
  if (!sample) return
  playTrack({
    id: sample.id,
    title: song.title,
    source: `/audio/${version.file}`,
    kicker: `${version.kind} · ${version.attribution}`,
    fileLabel: version.durationLabel || version.kind,
    kind: 'sample',
  })
}

function isPlaying(version: ResearchVersion, song: SongKnowledge): boolean {
  return selectedTrack.value?.id === song.recording?.id
    && selectedTrack.value?.source === `/audio/${version.file}`
}
</script>

<template>
  <div class="home-page">
    <section class="shell hero" aria-labelledby="home-title">
      <span class="eyebrow"><!-- taste-skill-ignore: 保留原型旋转眉题。 -->童年书房 · CHILDHOOD LIBRARY</span>
      <h1 id="home-title">把值得一听再听的儿歌，<br><span class="accent">一首一首收进来。</span></h1>
      <p class="hero-desc">这里收着真实录音、逐字歌词与曲谱，也收着每首歌的来历。挑一首，先听听着 —— 想知道词、想看谱、想读它的故事，点开就知道。</p>
      <div class="hero-actions">
        <RouterLink class="button button-primary" to="/works">开始听歌 <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button" to="/music/catalog">翻童谣目录</RouterLink>
      </div>
    </section>

    <nav class="shell summary-strip" aria-label="书房收录概况">
      <RouterLink v-for="item in summary" :key="item.label" :to="item.to">
        <strong>{{ item.value }}</strong><span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <section class="shell section-block featured" aria-labelledby="featured-title">
      <div class="section-heading">
        <h2 id="featured-title">现在可以听</h2>
        <p>下面 {{ featured.length }} 首是真实人声录音。点封面或「看详情」都能进到那首歌的完整页面。</p>
      </div>
      <div class="work-grid">
        <article v-for="song in featured" :key="song.slug" class="work-card" :data-work="song.slug">
          <RouterLink class="work-cover" :to="`/songs/${song.slug}`" :aria-label="`查看《${song.title}》`">
            <img :src="assetUrl(song.cover!)" :alt="song.coverAlt ?? song.title" loading="lazy">
          </RouterLink>
          <div class="work-body">
            <h3><RouterLink :to="`/songs/${song.slug}`">{{ song.title }}</RouterLink></h3>
            <p v-if="firstLyricLine(song)" class="work-lyric">{{ firstLyricLine(song) }}</p>
            <p class="work-credit">{{ songWriterCredit(song) }}</p>
            <p class="work-meta">{{ songEra(song) }} · {{ song.durationLabel ?? '时长待核' }}</p>
            <div class="work-actions">
              <button
                v-if="song.listening"
                type="button"
                class="play-button"
                :data-play="song.slug"
                :aria-label="`试听《${song.title}》`"
                :aria-pressed="isPlaying(song.listening, song)"
                @click="listen(song.listening, song)"
              >{{ isPlaying(song.listening, song) ? '正在播放' : '试听' }} <span aria-hidden="true">▶</span></button>
              <RouterLink :to="`/songs/${song.slug}`">看详情 →</RouterLink>
            </div>
          </div>
        </article>
      </div>
      <p class="featured-more"><RouterLink to="/works">看全部 {{ playableSongs.length }} 首可听的歌 →</RouterLink></p>
    </section>

    <section class="shell section-block themes" aria-labelledby="themes-title">
      <div class="section-heading">
        <h2 id="themes-title">按什么逛</h2>
        <p>八个主题，每个主题下都是一整片同源的歌。挑一个进去，比从头翻省力。</p>
      </div>
      <div class="theme-grid">
        <RouterLink
          v-for="theme in specialtyDefinitions"
          :key="theme.id"
          class="theme-card"
          :class="`is-${theme.tone}`"
          :to="`/music/specialties/${theme.id}`"
        >
          <span class="theme-no">{{ theme.no }}</span>
          <span class="theme-name">{{ theme.name }}</span>
          <span class="theme-desc">{{ theme.shortDescription }}</span>
        </RouterLink>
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
          <span class="reading-name">完整童谣目录</span>
          <strong>{{ catalogStats.total }} 首</strong>
          <p>《中国儿童歌曲百年经典》已核对的公开目录，按卷与年代排好，每条都留着原文行号。</p>
          <span class="reading-go">翻目录 <span aria-hidden="true">→</span></span>
        </RouterLink>
      </div>
    </section>

    <section class="shell section-block boundary" aria-label="来源与使用说明">
      <details>
        <summary>关于来源、版本与权利</summary>
        <p>本站录音用于内部研究试听；外部音源只跳原站，不提供下载或再分发。每条目录记录保留其公开目录行号，可在 GitHub 独立复核。原设计稿仍可<a href="/dir-3.html">单独打开</a>。</p>
      </details>
    </section>

    <ClLibraryMap />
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
.work-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; }
.work-card { min-width: 0; display: flex; flex-direction: column; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 沿用原型作品卡硬阴影。 */ }
.work-cover { display: block; aspect-ratio: 4 / 3; overflow: hidden; border-bottom: var(--line); background: var(--paper); }
.work-cover img { display: block; width: 100%; height: 100%; object-fit: cover; }
.work-body { display: flex; flex: 1; flex-direction: column; padding: 14px 14px 16px; }
.work-body h3 { margin: 0 0 6px; font-family: var(--serif); font-size: 21px; font-weight: 900; line-height: 1.35; overflow-wrap: anywhere; }
.work-body h3 a { color: inherit; text-decoration: none; }
.work-body h3 a:hover { text-decoration: underline; text-underline-offset: 4px; }
/* The opening line is the strongest thing we know about a song; showing it on
   the card turns the grid from a list of files into a shelf of songs. */
.work-lyric { margin: 0 0 8px; font-family: var(--serif); font-size: 15px; font-weight: 700; line-height: 1.6; color: var(--ink); }
.work-credit { margin: 0 0 4px; font-size: 13px; font-weight: 800; line-height: 1.55; }
.work-meta { margin: 0 0 14px; font-size: 12px; color: var(--ink-soft); }
.work-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: auto; padding-top: 12px; border-top: 2px dashed var(--ink); font-size: 13px; font-weight: 800; }
.play-button { min-height: 42px; padding: 7px 12px; border: 2px solid var(--ink); border-radius: 0; background: var(--yellow); font-size: 13px; font-weight: 900; }
.play-button[aria-pressed="true"] { background: var(--green); color: var(--paper-light); }
.work-actions a { min-height: 42px; display: inline-flex; align-items: center; text-underline-offset: 4px; }
.featured-more { margin: 18px 0 0; font-size: 14px; font-weight: 800; }
.featured-more a { min-height: 44px; display: inline-flex; align-items: center; text-underline-offset: 4px; }
.theme-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.theme-card { min-width: 0; display: flex; flex-direction: column; gap: 4px; padding: 16px 16px 18px; border: var(--line); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 沿用原型硬阴影。 */ text-decoration: none; }
.theme-card:hover { translate: -2px -2px; }
.theme-no { font-family: var(--serif); font-size: 13px; font-weight: 900; color: var(--ink-soft); }
.theme-name { font-family: var(--serif); font-size: 21px; font-weight: 900; }
.theme-desc { font-size: 13px; line-height: 1.6; color: var(--ink-soft); }
.theme-card.is-red { background: #fbe3dd; }
.theme-card.is-yellow { background: #fdf1c9; }
.theme-card.is-blue { background: #dfe8fb; }
.theme-card.is-green { background: #e2ebd7; }
.theme-card.is-brown { background: #efe7da; }
.reading-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.reading-card { min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 20px 18px; border: var(--line); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 沿用原型场馆卡硬阴影。 */ text-decoration: none; }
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
@media (max-width: 1000px) { .work-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .theme-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .reading-grid { grid-template-columns: 1fr; } }
@media (max-width: 640px) {
  .home-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .hero { padding-block: 32px 22px; }
  .hero-desc { font-size: 16px; }
  .summary-strip { gap: 4px 16px; padding-bottom: 18px; }
  .summary-strip strong { font-size: 18px; }
  .work-grid, .theme-grid { grid-template-columns: 1fr; }
}
</style>
