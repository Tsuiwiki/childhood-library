<script setup lang="ts">
import { computed } from 'vue'
import ClSongCoverWall, { type CoverWallSong } from '@/components/ClSongCoverWall.vue'
import ClSongRow from '@/components/ClSongRow.vue'
import { publishedSongs, type PublishedSong } from '@/research/readerSongs'
import { specialtyDefinitions } from '@/research/specialties'
import { readerEra } from './readerViewModel'

/**
 * 音乐馆按主题听歌。主题、歌曲行与封面墙都只看正式发布层；
 * 一首不能播的歌不会因为已有书目或封面而混进来。
 */
interface ThemeBlock {
  id: string
  no: string
  name: string
  description: string
  tone: string
  songs: PublishedSong[]
  types: string[]
  regions: string[]
  stories: PublishedSong[]
}

const themes = computed<ThemeBlock[]>(() =>
  specialtyDefinitions
    .map((theme) => {
      const songs = publishedSongs.filter((song) => song.specialtyGroups.includes(theme.id))
      return {
        id: theme.id,
        no: theme.no,
        name: theme.name,
        description: theme.description,
        tone: theme.tone,
        songs,
        types: [...new Set(songs.map((song) => song.type).filter((type): type is string => Boolean(type)))],
        regions: [...new Set(songs.map((song) => song.region).filter((region): region is string => Boolean(region)))],
        stories: songs.filter((song) => Boolean(song.lyricLine)),
      }
    })
    .filter((theme) => theme.songs.length > 0),
)

/** 封面按策展 id 命名；站内 slug 可能是目录号，所以两种编号分别传。 */
const coverWallSongs = computed<CoverWallSong[]>(() =>
  publishedSongs
    .filter((song) => Boolean(song.cover))
    .map((song) => ({
      slug: song.slug,
      coverId: song.specialtyId,
      title: song.title,
      cover: song.cover,
      coverAlt: song.coverAlt ?? `《${song.title}》原创封面`,
      status: 'audible',
      era: readerEra(song.era),
      region: song.region,
      specialty: song.specialtyGroups
        .map((id) => specialtyDefinitions.find((theme) => theme.id === id)?.name)
        .filter((name): name is string => Boolean(name))
        .join(' · ') || undefined,
      to: `/songs/${song.slug}`,
    })),
)

function storyMeta(song: PublishedSong): string {
  return [readerEra(song.era), song.region, song.type].filter(Boolean).join(' · ')
}
</script>

<template>
  <div class="music-page">
    <section class="shell hero" aria-labelledby="page-title">
      <span class="eyebrow"><!-- taste-skill-ignore: 保留原型旋转眉题。 -->儿童音乐馆 · MUSIC HALL</span>
      <h1 id="page-title">按主题，<br><span class="accent">一首一首听过去。</span></h1>
      <p class="hero-desc">童年的歌、大自然的歌、游戏与伙伴、月亮与摇篮曲……这里只摆出现在就能播放的 {{ publishedSongs.length }} 首。挑一个主题，点歌名听完整的一首。</p>
      <div class="hero-actions">
        <RouterLink class="button button-primary" to="/works">先听这 {{ publishedSongs.length }} 首 <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button" to="/music/catalog">翻完整目录</RouterLink>
        <a v-if="coverWallSongs.length" class="button" href="#cover-wall">看 {{ coverWallSongs.length }} 张封面</a>
        <a class="button" href="#themes">看 {{ themes.length }} 个主题</a>
      </div>
    </section>

    <section class="shell themes" id="themes" aria-labelledby="themes-title">
      <div class="section-heading">
        <h2 id="themes-title">{{ themes.length }} 个主题</h2>
        <p>按歌里唱的内容分。每个主题只列出现在能听的歌。</p>
      </div>
      <div class="theme-grid">
        <a
          v-for="theme in themes"
          :key="theme.id"
          class="theme-card"
          :class="`is-${theme.tone}`"
          :href="`#theme-${theme.id}`"
        >
          <span class="theme-no">{{ theme.no }}</span>
          <span class="theme-name">{{ theme.name }}</span>
          <span class="theme-desc">{{ theme.description }}</span>
          <span class="theme-count">{{ theme.songs.length }} 首 · 都能听</span>
        </a>
      </div>
    </section>

    <section class="shell theme-blocks" aria-labelledby="theme-songs-title">
      <h2 id="theme-songs-title" class="visually-hidden">每个主题下的歌</h2>
      <article v-for="theme in themes" :key="theme.id" class="theme-block" :id="`theme-${theme.id}`">
        <header class="theme-block__head">
          <span class="theme-block__no">{{ theme.no }}</span>
          <h3>{{ theme.name }}</h3>
          <p>{{ theme.description }}</p>
          <p class="theme-block__count">{{ theme.songs.length }} 首 · 点歌名打开歌曲页</p>
        </header>

        <ul class="theme-songs">
          <ClSongRow
            v-for="(song, index) in theme.songs"
            :key="song.slug"
            :song="{
              slug: song.slug,
              title: song.title,
              lyricLine: song.lyricLine,
              era: readerEra(song.era),
              region: song.region,
              audible: true,
              hasWords: song.hasWords,
              hasScore: song.hasScore,
              no: index + 1,
            }"
          />
        </ul>

        <aside v-if="theme.stories.length" class="theme-story">
          <h4>从一句词认识它</h4>
          <p v-if="theme.types.length || theme.regions.length" class="theme-story__lead">
            这个主题里的歌<template v-if="theme.types.length">，题材有{{ theme.types.join('、') }}</template><template v-if="theme.regions.length">，来自{{ theme.regions.join('、') }}</template>。
          </p>
          <ul class="theme-story__list">
            <li v-for="story in theme.stories" :key="story.slug">
              <RouterLink class="theme-story__title" :to="`/songs/${story.slug}`">{{ story.title }}</RouterLink>
              <span class="theme-story__quote">{{ story.lyricLine }}</span>
              <span v-if="storyMeta(story)" class="theme-story__meta">{{ storyMeta(story) }}</span>
            </li>
          </ul>
        </aside>
      </article>
    </section>

    <section v-if="coverWallSongs.length" class="shell cover-wall-section" id="cover-wall" aria-labelledby="cover-wall-title">
      <div class="section-heading">
        <h2 id="cover-wall-title">{{ coverWallSongs.length }} 首有封面的歌</h2>
        <p>每一张都对应一首现在能听的歌。封面按构图簇打散排开，点歌名就能进入歌曲页。</p>
      </div>
      <ClSongCoverWall :songs="coverWallSongs" published-only />
    </section>

    <section class="shell catalogue" aria-labelledby="catalogue-title">
      <div class="catalogue-band">
        <div class="copy">
          <h2 id="catalogue-title">完整歌曲目录 · {{ publishedSongs.length }} 首</h2>
          <p>目录里的每一首都能直接播放。可以按中国经典、世界经典分类，也可以搜索歌名。</p>
        </div>
        <div class="catalogue-links">
          <RouterLink class="button" to="/music/catalog">翻完整目录</RouterLink>
          <RouterLink class="button" to="/works">连续听歌 <span aria-hidden="true">→</span></RouterLink>
          <RouterLink class="button" to="/favorites">我的收藏</RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.music-page { --page-width: 1280px; }
.music-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.hero { padding-block: 60px 50px; }
.hero h1 { margin-bottom: 18px; font-family: var(--serif); font-size: clamp(42px, 3vw, 64px); font-weight: 900; line-height: 1.14; letter-spacing: -.04em; }
.accent { color: var(--red); }
.hero-desc { max-width: 660px; margin-bottom: 26px; font-size: 18px; line-height: 1.9; font-weight: 500; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 16px; }
.themes { padding-block: 24px 36px; scroll-margin-top: 104px; }
.section-heading { margin-bottom: 30px; }
.section-heading h2 { margin-bottom: 6px; font-family: var(--serif); font-size: clamp(26px, 3vw, 34px); font-weight: 900; }
.section-heading p { margin: 0; color: var(--ink-soft); font-size: 15px; line-height: 1.8; }
.theme-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.theme-card { display: flex; flex-direction: column; gap: 6px; padding: 16px 16px 18px; border: 1.5px solid color-mix(in srgb, var(--ink) 72%, transparent); background: var(--paper-light); box-shadow: 0 1px 0 color-mix(in srgb, var(--ink) 22%, transparent); text-decoration: none; transition: translate .16s ease, box-shadow .16s ease; }
.theme-card:hover { translate: -2px -2px; box-shadow: 3px 3px 0 color-mix(in srgb, var(--ink) 55%, transparent); }
.theme-card:focus-visible { outline: var(--focus-ring); outline-offset: 3px; }
.theme-no { font-family: var(--serif); font-size: 13px; font-weight: 900; color: var(--ink-soft); }
.theme-name { font-family: var(--serif); font-size: 20px; font-weight: 900; }
.theme-desc { font-size: 13px; line-height: 1.65; color: var(--ink-soft); }
.theme-count { margin-top: auto; font-size: 12px; font-weight: 800; color: var(--ink-soft); }
.theme-card.is-red { background: #fbe3dd; }
.theme-card.is-yellow { background: #fdf1c9; }
.theme-card.is-blue { background: #dfe8fb; }
.theme-card.is-green { background: #e2ebd7; }
.theme-card.is-brown { background: #efe7da; }
.theme-blocks { padding-block: 8px 20px; }
.theme-block { padding-block: 28px; border-top: var(--rule-group); scroll-margin-top: 96px; }
.theme-block__head { margin-bottom: 14px; }
.theme-block__no { font-family: var(--serif); font-size: 13px; font-weight: 900; color: var(--ink-soft); }
.theme-block__head h3 { margin: 2px 0 6px; font-family: var(--serif); font-size: clamp(24px, 2.6vw, 32px); font-weight: 900; }
.theme-block__head p { margin: 0; max-width: 720px; color: var(--ink-soft); font-size: 15px; line-height: 1.8; }
.theme-block__count { margin-top: 6px !important; font-size: 13px !important; font-weight: 800; }
.theme-songs { margin: 0; padding: 0; list-style: none; }
.theme-story { margin-top: 18px; padding: 16px 18px; border-left: 4px solid var(--blue); background: var(--paper-light); }
.theme-story h4 { margin: 0 0 8px; font-size: 13px; font-weight: 900; letter-spacing: .16em; color: var(--ink-soft); }
.theme-story__lead { margin: 0 0 12px; font-size: 14px; line-height: 1.8; }
.theme-story__list { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.theme-story__list li { display: grid; gap: 3px; }
.theme-story__title { font-family: var(--serif); font-size: 17px; font-weight: 900; text-decoration: none; }
.theme-story__title:hover { text-decoration: underline; text-underline-offset: 4px; }
.theme-story__quote { font-family: var(--serif); font-size: 15px; line-height: 1.7; color: var(--quote); }
.theme-story__meta { font-size: 12px; color: var(--ink-soft); }
.cover-wall-section { padding-block: 24px 40px; scroll-margin-top: 96px; }
.catalogue { padding-block: 24px 56px; }
.catalogue-band { border: var(--line); background: var(--blue); box-shadow: var(--shadow); /* taste-skill-ignore: 保留原型目录横幅硬阴影。 */ color: var(--paper-light); padding: 32px; display: flex; align-items: center; gap: 26px; flex-wrap: wrap; }
.copy { flex: 1 1 380px; }
.catalogue-band h2 { font-family: var(--serif); font-size: 26px; font-weight: 900; margin-bottom: 8px; }
.catalogue-band p { margin: 0; font-size: 15px; line-height: 1.8; }
.catalogue-links { display: flex; flex-wrap: wrap; gap: 12px; }
.catalogue-band .button { background: var(--yellow); color: var(--ink); flex-shrink: 0; }
@media (max-width: 1000px) { .theme-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 640px) {
  .music-page > .shell { width: min(calc(100% - 32px), var(--page-width)); }
  .theme-grid { grid-template-columns: 1fr; }
  .hero { padding-block: 40px 36px; }
  .hero h1 { font-size: clamp(34px, 10vw, 48px); }
  .catalogue-band { padding: 26px 22px; }
}
</style>
