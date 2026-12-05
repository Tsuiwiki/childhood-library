<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { useAudioPlayer } from '@/composables/useAudioPlayer'
import { catalogDocumentUrl, catalogLineUrl, catalogVolumeInfo } from '@/research/catalog'
import { assetUrl, externalUrl, formatBytes, type ResearchVersion } from '@/research/samples'
import {
  playableSongs,
  readableNote,
  songBySlug,
  songCredit,
  songEra,
  type SongKnowledge,
} from '@/research/songKnowledge'

const route = useRoute()
const { playTrack, selectedTrack } = useAudioPlayer()

const slug = computed(() => String(route.params.slug ?? ''))
const song = computed<SongKnowledge | undefined>(() => songBySlug(slug.value))

const volumeLabels = computed(() =>
  (song.value?.catalogEntries ?? []).map((entry) => catalogVolumeInfo[entry.volume].label),
)

const eraLine = computed(() => {
  if (!song.value) return ''
  const parts = [songEra(song.value)]
  if (song.value.eraRanges.length && !song.value.years.length) {
    parts.push(`《中国儿童歌曲百年经典》${volumeLabels.value.join('、')}卷`)
  }
  return parts.join(' · ')
})

const clueUrl = computed(() =>
  song.value?.clue ? `${catalogDocumentUrl}#L${song.value.clue.sourceLine}` : '',
)

const creditLine = computed(() => {
  if (!song.value) return ''
  const credits = song.value.clue?.credits
  if (!credits) return songCredit(song.value)
  if (song.value.author && !song.value.attribution?.includes(credits)) {
    return `${credits} · ${song.value.author}`
  }
  return song.value.attribution || credits
})

const hasOriginFacts = computed(() => {
  const current = song.value
  if (!current) return false
  return Boolean(
    current.clue
    || current.catalogEntries.length
    || current.regions.length
    || current.types.length,
  )
})

const playable = computed(() => song.value?.versions.length !== 0)

function listen(version: ResearchVersion): void {
  if (!song.value?.recording) return
  const sample = song.value.recording
  playTrack({
    id: sample.id,
    title: song.value.title,
    source: `/audio/${version.file}`,
    kicker: `${version.kind} · ${version.attribution}`,
    fileLabel: version.durationLabel || version.kind,
    kind: 'sample',
  })
}

function isPlaying(version: ResearchVersion): boolean {
  return selectedTrack.value?.id === song.value?.recording?.id
    && selectedTrack.value?.source === `/audio/${version.file}`
}

function printLyrics(): void {
  window.print()
}

watchEffect(() => {
  if (song.value) document.title = `${song.value.title}｜童年书房`
})
</script>

<template>
  <div v-if="!song" class="shell song-missing">
    <h1>没找到这首歌</h1>
    <p>这个地址对应的歌不在书房里。可以从下面几首开始，或者回到童谣目录自己找。</p>
    <div class="song-missing__list">
      <RouterLink v-for="item in playableSongs.slice(0, 6)" :key="item.slug" :to="`/songs/${item.slug}`">
        {{ item.title }}
      </RouterLink>
    </div>
    <RouterLink class="button" to="/music/catalog">翻百年儿歌目录</RouterLink>
  </div>

  <article v-else class="song-page">
    <div class="shell">
      <RouterLink class="song-back" to="/music/catalog">← 全部童谣</RouterLink>

      <header class="song-head">
        <figure v-if="song.cover" class="song-cover">
          <img :src="assetUrl(song.cover)" :alt="song.coverAlt ?? song.title" width="800" height="600">
        </figure>
        <div class="song-head__text">
          <h1>{{ song.title }}</h1>
          <p class="song-head__era">{{ eraLine }}</p>
          <p class="song-head__credit">{{ creditLine }}</p>
          <ul class="song-tags">
            <li v-for="region in song.regions" :key="region">{{ region }}</li>
            <li v-for="type in song.types" :key="type">{{ type }}</li>
            <li v-for="sp in song.specialties" :key="sp.id">
              <RouterLink :to="`/music/specialties/${sp.id}`">{{ sp.name }}</RouterLink>
            </li>
          </ul>
          <div class="song-actions">
            <button
              v-if="playable"
              type="button"
              class="button button-primary"
              @click="listen(song.versions[0])"
            >▶ 播放 {{ song.durationLabel ?? '' }}</button>
            <span v-else class="song-actions__pending">录音待补</span>
            <a v-if="song.score" class="button" href="#song-score">看曲谱</a>
            <button v-if="song.lyrics?.length" type="button" class="button" @click="printLyrics">打印歌词</button>
          </div>
        </div>
      </header>

      <section class="song-section" aria-labelledby="song-sing-title">
        <h2 id="song-sing-title">唱</h2>
        <div v-if="playable" class="song-versions">
          <article v-for="version in song.versions" :key="version.file" class="song-version">
            <div class="song-version__head">
              <h3>{{ version.versionLabel || version.kind }}</h3>
              <span class="song-version__time">{{ version.durationLabel || '时长待核' }}</span>
            </div>
            <p class="song-version__author">{{ version.author || version.attribution }}</p>
            <p v-if="version.deliveryNote" class="song-version__note">{{ version.deliveryNote }}</p>
            <p v-if="version.versionNote" class="song-version__note">{{ version.versionNote }}</p>
            <div class="song-version__actions">
              <button
                type="button"
                class="play-button"
                :aria-pressed="isPlaying(version)"
                @click="listen(version)"
              >{{ isPlaying(version) ? '正在播放' : '试听' }} <span aria-hidden="true">▶</span></button>
              <a v-if="externalUrl(version.sourcePage)" :href="externalUrl(version.sourcePage)!" target="_blank" rel="noopener noreferrer">录音来源 ↗</a>
            </div>
          </article>
        </div>
        <div v-else class="song-blank">
          <p v-if="song.recording && !song.listening">这首歌目前只有程序合成的示范音，不是原曲唱例，因此不在这里展示。可以先看下面的歌词与曲谱，或从外部流传版本里找真实录音。</p>
          <p v-else>这首歌还没有收录可以听的录音版本。{{ song.audioLinks.length ? `已登记 ${song.audioLinks.length} 条外部音源线索，可以先从这些线索听起来。` : '目前只有题名与年代记录。' }}</p>
        </div>
      </section>

      <section class="song-section" aria-labelledby="song-lyrics-title">
        <h2 id="song-lyrics-title">词</h2>
        <div v-if="song.lyrics?.length" class="song-lyrics">
          <h3>{{ song.lyricsTitle || '歌词' }}</h3>
          <div class="song-lyrics__lines">
            <p v-for="line in song.lyrics" :key="line">{{ line }}</p>
          </div>
          <p v-if="song.lyricsNote" class="song-lyrics__note">{{ song.lyricsNote }}</p>
        </div>
        <div v-else class="song-blank">
          <p>歌词还没有逐字录进来。这首歌目前只登记了题名、年代和出处。</p>
        </div>
      </section>

      <section v-if="song.score" id="song-score" class="song-section" aria-labelledby="song-score-title">
        <h2 id="song-score-title">谱</h2>
        <div class="song-score">
          <div class="song-score__head">
            <h3>{{ song.scoreTitle || '曲谱' }}</h3>
            <div class="song-score__links">
              <a :href="assetUrl(song.score)" download>五线谱 SVG</a>
              <a v-if="song.scoreSource" :href="assetUrl(song.scoreSource)" download>MusicXML 源文件</a>
            </div>
          </div>
          <p v-if="song.scoreNote" class="song-score__note">{{ song.scoreNote }}</p>
          <div class="song-score__scroll" tabindex="0" role="region" :aria-label="`《${song.title}》曲谱，窄屏可横向滚动`">
            <img :src="assetUrl(song.score)" :alt="`《${song.title}》${song.scoreTitle || '曲谱'}`" width="1200" height="500">
          </div>
          <ul v-if="song.scoreReferences?.length" class="song-score__refs">
            <li v-for="reference in song.scoreReferences" :key="reference.url">
              <a v-if="externalUrl(reference.url)" :href="reference.url" target="_blank" rel="noopener noreferrer">{{ reference.title }} ↗</a>
              <span v-if="reference.note">：{{ reference.note }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="song-section" aria-labelledby="song-origin-title">
        <h2 id="song-origin-title">来历</h2>
        <div class="song-origin">
          <p v-if="song.clue" class="song-origin__lead">{{ song.clue.background }}</p>
          <p v-else-if="song.notes.length" class="song-origin__lead">{{ readableNote(song.notes[0]) }}</p>
          <p v-else class="song-origin__lead song-origin__lead--blank">这段来历还没查清。目前只确认它出现在《中国儿童歌曲百年经典》的目录里。</p>

          <dl v-if="hasOriginFacts" class="song-origin__facts">
            <div v-if="song.clue?.credits"><dt>词曲</dt><dd>{{ song.clue.credits }}</dd></div>
            <div v-if="clueUrl"><dt>公开资料</dt><dd><a :href="clueUrl" target="_blank" rel="noopener noreferrer">500 首研究目录 · 第 6 节 L{{ song.clue?.sourceLine }} ↗</a></dd></div>
            <div v-if="song.catalogEntries.length"><dt>公开目录</dt><dd>{{ song.catalogEntries.map((e) => `${catalogVolumeInfo[e.volume].label}（${e.era}）· ${e.id}`).join('；') }}</dd></div>
            <div v-if="song.catalogEntries.length"><dt>原文出处</dt><dd><a :href="catalogLineUrl(song.catalogEntries[0])" target="_blank" rel="noopener noreferrer">{{ catalogLineUrl(song.catalogEntries[0]) }} ↗</a></dd></div>
            <div v-if="song.regions.length"><dt>流传地区</dt><dd>{{ song.regions.join('、') }}</dd></div>
            <div v-if="song.types.length"><dt>玩法类型</dt><dd>{{ song.types.join('、') }}</dd></div>
          </dl>

          <div v-if="song.audioLinks.length" class="song-origin__block">
            <h4>外部流传版本</h4>
            <ul>
              <li v-for="link in song.audioLinks" :key="link.id">
                <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.version }} · {{ link.platform }} ↗</a>
                <span v-if="link.note">{{ link.note }}</span>
              </li>
            </ul>
          </div>

          <div v-if="song.documents.length" class="song-origin__block">
            <h4>逐曲研究文档</h4>
            <ul>
              <li v-for="doc in song.documents" :key="doc.id">
                <a :href="`https://github.com/Tsuiwiki/childhood-library/blob/main/${doc.path}`" target="_blank" rel="noopener noreferrer">{{ doc.title }} ↗</a>
                <span>{{ doc.description }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <details class="song-sources">
        <summary>资料来源与权利说明</summary>
        <dl v-if="song.listening">
          <dt>来源名称</dt><dd>{{ song.listening.sourceTitle || '待补' }}</dd>
          <dt>许可状态</dt><dd>{{ song.listening.license || '待补' }}</dd>
          <dt>采集日期</dt><dd>{{ song.listening.retrievedOn || '待补' }}</dd>
          <dt>原始格式</dt><dd>{{ song.listening.downloadedFormat || '按现有音频文件记录' }}</dd>
          <dt>音频文件</dt><dd>{{ song.listening.file }} · {{ formatBytes(song.listening.bytes) }}</dd>
          <dt>SHA-256</dt><dd class="song-sources__hash">{{ song.listening.sha256 || '待补' }}</dd>
          <dt>研究边界</dt><dd>研究收录不等于公开播放、下载或分发授权；公开发布前仍须逐条复核。</dd>
        </dl>
        <dl v-else>
          <dt>来源名称</dt><dd>{{ song.notes[0] || '待补' }}</dd>
          <dt>研究边界</dt><dd>研究收录不等于公开播放、下载或分发授权；公开发布前仍须逐条复核。</dd>
        </dl>
      </details>
    </div>
  </article>
</template>

<style scoped>
.song-page { padding-block: 26px 50px; }
.song-page > .shell { width: min(calc(100% - 48px), 1080px); }
.song-back { display: inline-flex; align-items: center; min-height: 44px; margin-bottom: 12px; font-size: 14px; font-weight: 800; text-underline-offset: 4px; }
.song-head { display: grid; grid-template-columns: minmax(0, 260px) minmax(0, 1fr); gap: 26px; align-items: start; padding-bottom: 26px; border-bottom: var(--line); }
.song-cover { margin: 0; }
.song-cover img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--red); /* taste-skill-ignore: 沿用原型封面硬阴影。 */ }
.song-head h1 { margin: 0 0 10px; font-family: var(--serif); font-size: clamp(30px, 4.4vw, 46px); font-weight: 900; line-height: 1.25; letter-spacing: -.02em; overflow-wrap: anywhere; }
.song-head__era { margin: 0 0 4px; font-size: 15px; font-weight: 900; }
.song-head__credit { margin: 0 0 12px; font-size: 15px; color: var(--ink-soft); line-height: 1.6; }
.song-tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 16px; padding: 0; list-style: none; }
.song-tags li { padding: 2px 10px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 12px; font-weight: 800; }
.song-tags a { text-decoration: none; }
.song-tags a:hover { text-decoration: underline; }
.song-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.song-actions__pending { padding: 8px 14px; border: 2px dashed var(--ink); font-size: 13px; font-weight: 800; color: var(--ink-soft); }
.song-section { padding-block: 26px; border-bottom: var(--line); }
.song-section > h2 { margin: 0 0 16px; font-family: var(--serif); font-size: 13px; font-weight: 900; letter-spacing: .22em; color: var(--ink-soft); }
.song-versions { display: grid; gap: 14px; }
.song-version { padding: 16px 18px; border: var(--line); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 沿用原型硬阴影。 */ }
.song-version__head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; margin-bottom: 6px; }
.song-version__head h3 { margin: 0; font-family: var(--serif); font-size: 21px; font-weight: 900; }
.song-version__time { font-size: 13px; font-weight: 800; color: var(--ink-soft); }
.song-version__author { margin: 0 0 6px; font-size: 14px; font-weight: 800; }
.song-version__note { margin: 0 0 6px; font-size: 14px; line-height: 1.7; color: var(--ink-soft); }
.song-version__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin-top: 10px; }
.play-button { min-height: 42px; padding: 7px 14px; border: 2px solid var(--ink); border-radius: 0; background: var(--yellow); font-size: 13px; font-weight: 900; }
.play-button[aria-pressed="true"] { background: var(--accent-green-fill); color: var(--paper-light); }
.song-lyrics { padding: 20px 22px; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--blue); /* taste-skill-ignore: 沿用原型歌词卡硬阴影。 */ }
.song-lyrics h3 { margin: 0 0 14px; font-family: var(--serif); font-size: 20px; font-weight: 900; }
.song-lyrics__lines { display: grid; gap: 6px; }
.song-lyrics__lines p { margin: 0; font-family: var(--serif); font-size: 19px; font-weight: 700; line-height: 1.6; overflow-wrap: anywhere; }
.song-lyrics__note { margin: 16px 0 0; padding-top: 12px; border-top: 2px dashed var(--ink); font-size: 13px; color: var(--ink-soft); line-height: 1.65; }
.song-blank { padding: 16px 18px; border: 2px dashed var(--ink); }
.song-blank p { margin: 0; font-size: 14px; line-height: 1.75; color: var(--ink-soft); }
.song-score__head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 18px; margin-bottom: 8px; }
.song-score__head h3 { margin: 0; font-family: var(--serif); font-size: 20px; font-weight: 900; }
.song-score__links { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px; font-weight: 900; }
.song-score__note { margin: 0 0 12px; font-size: 13px; line-height: 1.65; color: var(--ink-soft); }
.song-score__scroll { max-width: 100%; overflow: auto; border: var(--line); background: var(--paper-light); overscroll-behavior: contain; }
.song-score__scroll img { display: block; width: 100%; min-width: 900px; height: auto; }
.song-score__refs { margin: 12px 0 0; padding-left: 20px; font-size: 13px; line-height: 1.7; }
.song-origin__lead { margin: 0 0 16px; font-family: var(--serif); font-size: 19px; font-weight: 700; line-height: 1.75; }
.song-origin__lead--blank { color: var(--ink-soft); font-weight: 500; }
.song-origin__facts { display: grid; gap: 0; margin: 0 0 18px; border: 2px solid var(--ink); background: var(--paper-light); }
.song-origin__facts div { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; padding: 9px 14px; }
.song-origin__facts div + div { border-top: 2px dashed var(--ink); }
.song-origin__facts dt { font-size: 13px; font-weight: 900; }
.song-origin__facts dd { margin: 0; font-size: 14px; overflow-wrap: anywhere; }
.song-origin__block { margin-top: 16px; }
.song-origin__block h4 { margin: 0 0 8px; font-size: 14px; font-weight: 900; }
.song-origin__block ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.song-origin__block li { font-size: 14px; line-height: 1.65; }
.song-origin__block a { font-weight: 900; text-underline-offset: 4px; }
.song-origin__block span { display: block; color: var(--ink-soft); font-size: 13px; }
.song-sources { margin-top: 26px; padding: 14px 18px; border: 2px dashed var(--ink); }
.song-sources summary { font-size: 13px; font-weight: 900; cursor: pointer; }
.song-sources dl { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 8px 16px; margin: 14px 0 0; }
.song-sources dt { font-size: 13px; font-weight: 900; }
.song-sources dd { margin: 0; font-size: 13px; line-height: 1.7; color: var(--ink-soft); overflow-wrap: anywhere; }
.song-sources__hash { font-family: ui-monospace, monospace; }
.song-missing { padding-block: 60px; width: min(calc(100% - 48px), 1080px); }
.song-missing h1 { margin: 0 0 10px; font-family: var(--serif); font-size: 34px; font-weight: 900; }
.song-missing p { margin: 0 0 18px; font-size: 15px; line-height: 1.8; }
.song-missing__list { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; }
.song-missing__list a { padding: 8px 14px; border: var(--line); background: var(--paper-light); font-weight: 800; text-decoration: none; }
@media (max-width: 760px) {
  .song-page { padding-block: 16px 36px; }
  .song-page > .shell, .song-missing { width: min(calc(100% - 32px), 1080px); }
  .song-head { grid-template-columns: 1fr; gap: 16px; }
  .song-cover { max-width: 280px; }
  .song-origin__facts div, .song-sources dl { grid-template-columns: 1fr; gap: 3px; }
  .song-origin__facts dd, .song-sources dd { margin-bottom: 8px; }
  .song-lyrics { padding: 16px; }
  .song-lyrics__lines p { font-size: 17px; }
}
</style>

<style>
@media print {
  .site-header,
  .site-footer,
  .audio-player,
  .song-back,
  .song-actions,
  .song-versions,
  .song-score,
  .song-origin,
  .song-sources,
  .song-missing__list {
    display: none !important;
  }
  .song-page > .shell {
    width: 100%;
  }
  .song-head {
    grid-template-columns: 1fr;
    padding-bottom: 12px;
  }
  .song-cover {
    max-width: 160px;
  }
  .song-section {
    padding-block: 12px;
    border-bottom: none;
  }
  .song-lyrics {
    box-shadow: none;
    border: none;
    padding: 0;
  }
  .song-lyrics__lines p {
    font-size: 15pt;
  }
}
</style>
