<script setup lang="ts">
/**
 * 一首儿歌，一行。
 *
 * 这一行的排布方式借自「词光 Word Atlas」的图鉴页：那���把一个词条压成
 * 一行 —— 编号、词形、级别、释义，靠留白和细分隔线组织，而不是靠卡片边框
 * 和色块标签。儿歌这边对应的是：序号、歌名、一句词、年代、能不能听。
 *
 * 为什么是行而不是卡：一屏要能翻很多首歌。卡片会把每首歌占成一大块，
 * 读���像看图片墙；行才像翻歌单。
 */
export interface SongRowItem {
  /** 稳定的站内标识，用于 key 与链接 */
  slug: string
  /** 歌名。读者看到的就是这个，不带采集期的版本后缀 */
  title: string
  /** 最耳熟能详的一句词 */
  lyricLine?: string
  /** 年代，如「1955 年」「1900—1948」 */
  era?: string
  /** 地区或民族 */
  region?: string
  /** 现在能不能听到 */
  audible: boolean
  /** 能不能读到词 */
  hasWords?: boolean
  /** 能不能看到谱 */
  hasScore?: boolean
  /** 站内序号，用于左侧编号位 */
  no?: number
}

withDefaults(
  defineProps<{
    song: SongRowItem
    /** 有录音时播放按钮的回调；不传就不渲染播放按钮 */
    onPlay?: (song: SongRowItem) => void
    /** 正在播放的是否是这一首 */
    playing?: boolean
  }>(),
  { onPlay: undefined, playing: false },
)
</script>

<template>
  <li class="cl-song-row" :class="{ 'is-playing': playing }">
    <span class="cl-song-row__no" aria-hidden="true">{{ song.no?.toString().padStart(3, '0') ?? '' }}</span>

    <div class="cl-song-row__main">
      <h3 class="cl-song-row__title">
        <RouterLink :to="`/songs/${song.slug}`">{{ song.title }}</RouterLink>
      </h3>
      <p v-if="song.lyricLine" class="cl-song-row__lyric">{{ song.lyricLine }}</p>
    </div>

    <p class="cl-song-row__meta">
      <span v-if="song.era">{{ song.era }}</span>
      <span v-if="song.region">{{ song.region }}</span>
    </p>

    <p class="cl-song-row__marks">
      <span v-if="song.hasWords" class="cl-song-row__mark" title="有歌词">词</span>
      <span v-if="song.hasScore" class="cl-song-row__mark" title="有曲谱">谱</span>
    </p>

    <div class="cl-song-row__action">
      <button
        v-if="song.audible && onPlay"
        type="button"
        class="cl-song-row__play"
        :aria-pressed="playing"
        @click="onPlay(song)"
      >{{ playing ? '正在播放' : '试听' }}<span aria-hidden="true"> ▶</span></button>
      <span v-else-if="!song.audible" class="cl-song-row__silent">暂无录音</span>
    </div>
  </li>
</template>

<style scoped>
/* 行的骨架：细横线 + 留白。没有硬阴影，没有黑边 —— 那是原型的语言，
   词光那种「安静地列出来」更能让一屏装下很多首歌。 */
.cl-song-row {
  display: grid;
  grid-template-columns: 3.4rem minmax(0, 1fr) auto auto auto;
  align-items: baseline;
  gap: 18px;
  padding: 16px 4px 15px;
  border-bottom: 1px solid color-mix(in srgb, var(--ink) 16%, transparent);
}

.cl-song-row:first-child { border-top: 1px solid color-mix(in srgb, var(--ink) 16%, transparent); }

/* 悬停时整行轻轻浮起来一点点。不做位移 —— 位移会让相邻行抖动。 */
.cl-song-row:hover { background: color-mix(in srgb, var(--yellow) 12%, transparent); }

.cl-song-row.is-playing { background: color-mix(in srgb, var(--yellow) 22%, transparent); }

.cl-song-row__no {
  font-family: var(--sans);
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: .06em;
  color: var(--ink-soft);
  opacity: .7;
}

.cl-song-row__main { min-width: 0; }

.cl-song-row__title {
  margin: 0;
  font-family: var(--serif);
  font-size: 21px;
  font-weight: 900;
  line-height: 1.3;
}

.cl-song-row__title a { color: inherit; text-decoration: none; }
.cl-song-row__title a:hover { text-decoration: underline; text-underline-offset: 4px; }
/* 键盘焦点要有明确的位置，不能只靠背景色 */
.cl-song-row__title a:focus-visible {
  outline: 3px solid var(--blue);
  outline-offset: 3px;
}

.cl-song-row__lyric {
  margin: 3px 0 0;
  font-family: var(--serif);
  font-size: 14px;
  line-height: 1.6;
  color: var(--ink-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cl-song-row__meta {
  display: flex;
  gap: 12px;
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-soft);
  white-space: nowrap;
}

.cl-song-row__marks { display: flex; gap: 5px; margin: 0; }

.cl-song-row__mark {
  display: inline-grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border: 1px solid color-mix(in srgb, var(--ink) 42%, transparent);
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-soft);
}

.cl-song-row__action { min-width: 5.4rem; text-align: right; }

.cl-song-row__play {
  padding: 6px 12px;
  border: 2px solid var(--ink);
  background: var(--paper-light);
  font-family: var(--sans);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.cl-song-row__play:hover { background: var(--yellow); }
.cl-song-row__play:focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }
.cl-song-row__play[aria-pressed='true'] { background: var(--accent-green-fill); color: var(--paper-light); }

/* 「暂无录音」是诚实告知，不是错误提示 —— 语气要轻 */
.cl-song-row__silent {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-soft);
  opacity: .62;
}

@media (max-width: 760px) {
  .cl-song-row {
    grid-template-columns: 2.4rem minmax(0, 1fr) auto;
    gap: 10px 12px;
  }
  .cl-song-row__meta { grid-column: 2; }
  .cl-song-row__marks { grid-column: 3; }
  .cl-song-row__action { grid-column: 3; }
  .cl-song-row__lyric { white-space: normal; }
}
</style>
