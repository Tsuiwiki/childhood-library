<script setup lang="ts">
/**
 * 一首儿歌的封面卡。
 *
 * 视觉来自 2026-12-06 的卡片重绘图：像一张放进卡片盒里的目录卡，
 * 顶部是歌名与藏书编号，中间是一幅内缩的插画，下面才是能读到的资料。
 * 首页、目录、听歌页、专题页和收藏页共用这一份结构与样式。
 *
 * 读者层只给真实资料；缺词、缺谱、缺演唱者时相应的行或标记不渲染。
 */
export interface SongCardItem {
  slug: string
  title: string
  /** 卡片右上角的藏书编号，如 `CN-013` / `CN-N05` */
  cardNo?: string
  /** 封面图路径，如 `song-assets/CN-C03-cover.svg` */
  cover?: string
  coverAlt?: string
  /** 最耳熟能详的一句词 */
  lyricLine?: string
  era?: string
  region?: string
  /** 演唱者 */
  artist?: string
  /** 音频时长 */
  duration?: string
  audible: boolean
  hasWords?: boolean
  hasScore?: boolean
  /** 封面图不额外传时用这个路径拼出来 */
  coverUrl?: string
}

withDefaults(
  defineProps<{
    song: SongCardItem
    onPlay?: (song: SongCardItem) => void
    /** 点「看详情」时的回调；不传就不渲染这个按钮 */
    onOpenDetail?: (song: SongCardItem) => void
    /** 收藏状态与切换回调；不传就不渲染收藏按钮 */
    favorited?: boolean
    onToggleFavorite?: (song: SongCardItem) => void
    playing?: boolean
  }>(),
  { onPlay: undefined, onOpenDetail: undefined, onToggleFavorite: undefined, playing: false, favorited: false },
)
</script>

<template>
  <article class="cl-song-card" :class="{ 'is-playing': playing }" :data-work="song.slug">
    <div class="cl-song-card__head">
      <span class="cl-song-card__kicker">{{ song.title }}</span>
      <span v-if="song.cardNo" class="cl-song-card__no">{{ song.cardNo }}</span>
    </div>

    <RouterLink class="cl-song-card__cover" :to="`/songs/${song.slug}`">
      <img
        v-if="song.coverUrl"
        :src="song.coverUrl"
        :alt="song.coverAlt ?? `《${song.title}》封面`"
        width="800"
        height="600"
        loading="lazy"
      >
      <span v-else class="cl-song-card__cover-empty" aria-hidden="true">{{ song.title.slice(0, 1) }}</span>
    </RouterLink>

    <div class="cl-song-card__body">
      <h3 class="cl-song-card__title">
        <RouterLink :to="`/songs/${song.slug}`">{{ song.title }}</RouterLink>
      </h3>

      <p v-if="song.lyricLine" class="cl-song-card__lyric">{{ song.lyricLine }}</p>

      <p class="cl-song-card__meta">
        <span v-if="song.artist">{{ song.artist }}</span>
        <span v-if="song.duration" class="cl-song-card__duration">{{ song.duration }}</span>
      </p>
      <p v-if="song.era || song.region" class="cl-song-card__sub">
        <span v-if="song.era">{{ song.era }}</span>
        <span v-if="song.region">{{ song.region }}</span>
        <span v-if="song.hasWords" class="cl-song-card__mark">词</span>
        <span v-if="song.hasScore" class="cl-song-card__mark">谱</span>
      </p>

      <div class="cl-song-card__foot">
        <button
          v-if="song.audible && onPlay"
          type="button"
          class="cl-song-card__play"
          :data-play="song.slug"
          :data-work-id="song.slug"
          data-audio-play="true"
          :aria-pressed="playing"
          @click="onPlay(song)"
        >{{ playing ? '正在播放' : '试听' }}<span aria-hidden="true"> ▶</span></button>
        <span v-else-if="!song.audible" class="cl-song-card__silent">暂无录音</span>
        <button
          v-if="onOpenDetail"
          type="button"
          class="cl-song-card__detail"
          :data-work-detail="song.slug"
          @click="onOpenDetail(song)"
        >看详情 →</button>
        <button
          v-if="onToggleFavorite"
          type="button"
          class="cl-song-card__favorite"
          :class="{ 'is-favorited': favorited }"
          :data-favorite="song.slug"
          :aria-pressed="favorited"
          :aria-label="favorited ? `取消收藏《${song.title}》` : `收藏《${song.title}》`"
          @click="onToggleFavorite(song)"
        >{{ favorited ? '♥' : '♡' }}</button>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* 目录卡：细墨线纸框、无硬阴影；悬停只轻微抬起。 */
.cl-song-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1.5px solid var(--ink);
  background: var(--paper-light);
  transition: translate .16s ease, box-shadow .16s ease;
}

.cl-song-card:hover {
  translate: -1px -1px;
  box-shadow: 2px 2px 0 color-mix(in srgb, var(--ink) 22%, transparent);
}

.cl-song-card.is-playing { background: color-mix(in srgb, var(--yellow) 12%, var(--paper-light)); }

.cl-song-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 14px 8px;
}

.cl-song-card__kicker {
  min-width: 0;
  overflow: hidden;
  font-family: var(--serif);
  font-size: 15px;
  font-weight: 900;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cl-song-card__no {
  flex: 0 0 auto;
  padding: 3px 7px;
  border: 1.2px solid var(--ink);
  border-radius: 2px;
  font-family: var(--sans);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: .02em;
  line-height: 1.2;
  white-space: nowrap;
}

.cl-song-card__cover {
  display: block;
  aspect-ratio: 4 / 3;
  margin: 0 14px;
  overflow: hidden;
  border: 1px solid var(--ink);
  background: var(--paper);
}

.cl-song-card__cover img { display: block; width: 100%; height: 100%; object-fit: cover; }

/* 没有封面时的占位：一个大字，纸张色，不是灰色方块 */
.cl-song-card__cover-empty {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  font-family: var(--serif);
  font-size: 64px;
  font-weight: 900;
  color: color-mix(in srgb, var(--ink) 22%, transparent);
}

.cl-song-card__body { display: flex; flex: 1; flex-direction: column; padding: 12px 14px 14px; }

.cl-song-card__title {
  margin: 0 0 5px;
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 900;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.cl-song-card__title a { color: inherit; text-decoration: none; }
.cl-song-card__title a:hover { text-decoration: underline; text-underline-offset: 4px; }
.cl-song-card__title a:focus-visible { outline: 3px solid var(--blue); outline-offset: 3px; }

/* 一句词是卡片上最打动人的东西，给它衬线体和克制的字号 */
.cl-song-card__lyric {
  display: -webkit-box;
  margin: 0 0 6px;
  overflow: hidden;
  font-family: var(--serif);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.55;
  color: var(--ink);
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
}

.cl-song-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px 10px;
  margin: 0 0 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

/* 时长用等宽数字，一眼看得出这是一段真实音频 */
.cl-song-card__duration {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  color: var(--ink-soft);
  white-space: nowrap;
}

.cl-song-card__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  margin: 0 0 12px;
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-soft);
}

.cl-song-card__favorite {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-left: auto;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  color: color-mix(in srgb, var(--ink) 42%, transparent);
  cursor: pointer;
}

.cl-song-card__favorite:hover { color: var(--red); }
.cl-song-card__favorite:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }
.cl-song-card__favorite.is-favorited { color: var(--red); }

.cl-song-card__mark {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1px solid color-mix(in srgb, var(--ink) 42%, transparent);
  font-size: 10px;
  font-weight: 800;
}

.cl-song-card__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  margin-top: auto;
}

.cl-song-card__play {
  padding: 6px 12px;
  border: 1.5px solid var(--ink);
  background: var(--paper-light);
  font-family: var(--sans);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.cl-song-card__play:hover { background: var(--yellow); }
.cl-song-card__play:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }
.cl-song-card__play[aria-pressed='true'] { background: var(--accent-green-fill); color: var(--paper-light); }

/* 「看详情」是文字链，不是第二个按钮 —— 播放键是这张卡上唯一的色面。 */
.cl-song-card__detail {
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--sans);
  font-size: 13px;
  font-weight: 800;
  text-underline-offset: 4px;
  cursor: pointer;
}
.cl-song-card__detail:hover { text-decoration: underline; }
.cl-song-card__detail:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }

.cl-song-card__silent {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-soft);
  opacity: .62;
}

@media (max-width: 400px) {
  .cl-song-card__head { padding: 8px 11px 7px; }
  .cl-song-card__cover { margin: 0 11px; }
  .cl-song-card__body { padding: 11px 11px 12px; }
}
</style>
