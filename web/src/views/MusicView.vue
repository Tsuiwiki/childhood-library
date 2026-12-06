<script setup lang="ts">
import { computed } from 'vue'
import ClLibraryMap from '@/components/ClLibraryMap.vue'
import ClSongCoverWall, { type CoverWallSong } from '@/components/ClSongCoverWall.vue'
import { audioSourceLinks } from '@/research/audioLinks'
import { catalogStats } from '@/research/catalog'
import { documentUrl, researchDocuments } from '@/research/documents'
import { allSongs, songEra } from '@/research/songKnowledge'
import { specialtyCount, specialtyDefinitions, specialtyRecordingCount } from '@/research/specialties'
import { songAudibility } from './songViewModel'

const latestDocuments = researchDocuments.filter((document) => document.id.startsWith('songs-') && document.id !== 'songs-500')

/**
 * 封面墙只收**有封面**的歌 —— 封面墙是「我们画过的那些」的目录，不是全量书目。
 * 没有封面的歌走书目那一侧，不在这张墙上出现占位卡。
 */
const coverWallSongs = computed<CoverWallSong[]>(() =>
  allSongs
    .filter((song) => Boolean(song.cover))
    .map((song) => ({
      slug: song.slug,
      title: song.title,
      cover: song.cover,
      // 105 张里只有 CN-C01 嵌了原稿插画，其余是程序生成的几何小景 —— alt 说实话。
      coverAlt:
        song.slug === 'CN-C01' ? '《让我们荡起双桨》封面 · 原稿插画' : undefined,
      status: songAudibility(song),
      era: songEra(song),
      region: song.regions[0],
      specialty: song.specialties[0]?.name,
      to: `/songs/${song.slug}`,
    })),
)

const pillars = [
  { key: 'ROOT', name: '中国经典', count: '55 首', description: '创作儿歌、传统童谣、地方歌谣、诗词音乐等。', className: 'p-china' },
  { key: 'WINDOW', name: '世界经典', count: '30 首', description: '多语言童谣、摇篮曲、儿童古典音乐等。', className: 'p-world' },
  { key: 'FUTURE', name: '优秀原创', count: '15 首', description: '通过编辑评审且授权路径清楚的原创作品。', className: 'p-original' },
]
</script>

<template>
  <div class="music-page">
    <section class="shell hero" aria-labelledby="page-title">
      <span class="eyebrow"><!-- taste-skill-ignore: 保留原型旋转眉题。 -->儿童音乐馆 · MUSIC HALL</span>
      <h1 id="page-title">以中国经典为根，<br><span class="accent">以世界经典为窗</span>，以优秀原创为未来。</h1>
      <p class="hero-desc">从经典童声合唱到各地童谣，按专题、年代和演唱版本慢慢翻；已有录音直接听，还在找的如实标出来。</p>
      <div class="hero-actions">
        <RouterLink class="button button-primary" to="/works">听已有录音 <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button" to="/music/catalog">百年儿歌目录 {{ catalogStats.total }} 首</RouterLink>
        <RouterLink class="button" to="/music/sources">音源链接 {{ audioSourceLinks.length }} 条</RouterLink>
        <a class="button" href="#specialties">看八个专题</a>
      </div>
    </section>

    <section class="shell specialties" id="specialties" aria-labelledby="spec-title">
      <div class="section-heading">
        <h2 id="spec-title">八个专题</h2>
        <p>音乐馆按八个内容专题策展。专题可以多选，不替代作品类型、地区、语言与年代等基础字段。</p>
      </div>
      <div class="spec-grid">
        <div v-for="specialty in specialtyDefinitions" :key="specialty.id" class="spec-item">
          <RouterLink
            class="spec-card"
            :class="`s-${specialty.id}`"
            :to="`/music/specialties/${specialty.id}`"
          >
            <span class="count">{{ specialtyCount(specialty.id) || '待授权' }}<template v-if="specialtyCount(specialty.id)"> 首</template></span>
            <span class="no">{{ specialty.no }} · {{ specialty.name }}</span>
            <h3>{{ specialty.name }}</h3>
            <p>{{ specialty.shortDescription }}</p>
            <span class="go">专题档案 <span aria-hidden="true">→</span></span>
          </RouterLink>
          <RouterLink
            v-if="specialtyRecordingCount(specialty.id)"
            class="spec-audio-link"
            :to="{ path: '/works', query: { topic: specialty.id } }"
          >已有录音 {{ specialtyRecordingCount(specialty.id) }} 首 <span aria-hidden="true">→</span></RouterLink>
          <span v-else class="spec-audio-empty">暂无已收录录音</span>
        </div>
      </div>
    </section>

    <section class="shell pillars" aria-labelledby="pillars-title">
      <div class="section-heading">
        <h2 id="pillars-title">三大支柱 · 首批 100 首种子库</h2>
        <p>启动期资源分配：中国经典 55%、世界经典 30%、优秀原创 15%。候选数、资料完整数、授权可播放数分别统计。</p>
      </div>
      <div class="pillar-row">
        <article v-for="pillar in pillars" :key="pillar.name" class="pillar-card" :class="pillar.className">
          <span class="kicker"><!-- taste-skill-ignore: 保留原型支柱标签。 -->{{ pillar.name }} · {{ pillar.key }}</span>
          <h3>{{ pillar.name }}</h3>
          <span class="num">{{ pillar.count }}</span>
          <p>{{ pillar.description }}</p>
        </article>
      </div>
    </section>

    <section class="shell catalogue" aria-labelledby="catalogue-title">
      <div class="catalogue-band">
        <div class="copy">
          <h2 id="catalogue-title">发现目录 · 105 条已登记</h2>
          <p>中国经典 55 张资料卡与世界经典 47 条资料卡，另有《中国儿童歌曲百年经典》已核对的 {{ catalogStats.total }} 首公开目录。点开目录，按采集进度找能听的版本。</p>
        </div>
        <div class="catalogue-links">
          <RouterLink class="button" to="/music/catalog">翻百年目录</RouterLink>
          <RouterLink class="button" to="/works">打开内部曲目 <span aria-hidden="true">→</span></RouterLink>
        </div>
      </div>
    </section>

    <section class="shell cover-wall-section" aria-labelledby="cover-wall-title">
      <div class="section-heading">
        <h2 id="cover-wall-title">{{ coverWallSongs.length }} 首有封面的歌</h2>
        <p>同一套剪贴簿小景，本站程序绘制。只有 CN-C01 一张是原稿插画，其余按构图簇打散排开 —— 同一套构图最多重复 14 次，摊开才不会「这张我见过」。</p>
      </div>
      <ClSongCoverWall :songs="coverWallSongs" />
    </section>

    <section class="shell research-shelf" aria-label="研究与来源档案">
      <details>
        <summary>逐曲研究档案与馆藏边界 <span aria-hidden="true">＋</span></summary>
        <div class="research-shelf-heading"><p>底层资料：逐曲研究批次、八个专题依据与权利边界，需要核对时再展开。</p><RouterLink class="button" to="/library">在资料总览中查找</RouterLink></div>
        <div class="research-document-list">
          <a v-for="document in latestDocuments" :key="document.id" :href="documentUrl(document.path)" target="_blank" rel="noopener noreferrer"><span>{{ document.updated }}</span><h3>{{ document.title }}</h3><p>{{ document.description }}</p><b>关联：{{ document.workTitles.join(' · ') }}</b></a>
        </div>
        <p class="footnote">音乐馆导览依据《儿童经典音乐图书馆建设方案》§2.1 八个专题与 §11 信息架构整理；内部曲目页共登记 58 条研究记录，其中 25 首收录了可以听的真实录音，其余只有题名与资料线索。完整 105 条正式业务目录尚未导入数据库。候选目录不构成法律意见，也不授予第三方内容使用权。</p>
      </details>
    </section>

    <ClLibraryMap current="music" />
  </div>
</template>

<style scoped>
.music-page { --page-width: 1280px; }
.music-page > .shell { width: min(calc(100% - 48px), var(--page-width)); }
.hero { padding-block: 60px 50px; }
.hero h1 { margin-bottom: 18px; font-family: var(--serif); font-size: clamp(42px, 5vw, 64px); font-weight: 900; line-height: 1.14; letter-spacing: -.04em; }
.accent { color: var(--red); }
.hero-desc { max-width: 620px; margin-bottom: 26px; font-size: 18px; line-height: 1.9; font-weight: 500; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 16px; }
.specialties, .pillars { padding-block: 24px 36px; scroll-margin-top: 104px; }
.section-heading { margin-bottom: 30px; }
.spec-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
.spec-item { min-width: 0; display: flex; flex-direction: column; }
.spec-card { flex: 1; display: flex; flex-direction: column; gap: 8px; text-align: left; border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--ink); /* taste-skill-ignore: 保留原型专题卡硬阴影。 */ padding: 18px 16px; text-decoration: none; transition: translate .15s ease, box-shadow .15s ease; position: relative; }
.spec-card:hover { translate: -2px -2px; box-shadow: 7px 7px 0 var(--ink); /* taste-skill-ignore: 保留原型专题卡悬停硬阴影。 */ }
.no { font-size: 12px; font-weight: 900; letter-spacing: .1em; }
.spec-card h3 { margin: 0; font-family: var(--serif); font-size: 20px; font-weight: 900; }
.spec-card p { margin: 0; font-size: 13px; color: var(--ink-soft); line-height: 1.55; }
.go { margin-top: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; }
.spec-audio-link, .spec-audio-empty { min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 10px 4px 0 0; padding: 8px 12px; border: 2px solid var(--ink); background: var(--yellow); font-size: 13px; font-weight: 900; text-decoration: none; }
.spec-audio-link { box-shadow: 3px 3px 0 var(--ink); /* taste-skill-ignore: 保留原型按钮硬阴影。 */ }
.spec-audio-empty { justify-content: flex-start; background: var(--paper); color: var(--ink-soft); }
.count { position: absolute; top: -11px; right: 12px; padding: 1px 8px; border: 2px solid var(--ink); background: var(--yellow); font-size: 11px; font-weight: 800; transform: rotate(2deg); }
.s-childhood .no { color: var(--red); } .s-nature .no { color: var(--green); } .s-play .no { color: #8a640b; } .s-lullaby .no, .s-world .no { color: var(--blue); } .s-classical .no, .s-forgotten .no { color: var(--brown); } .s-original .no { color: var(--green); }
.pillar-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
.pillar-card { border: var(--line); background: var(--paper-light); box-shadow: var(--shadow); /* taste-skill-ignore: 保留原型支柱与目录横幅硬阴影。 */ padding: 22px 20px; }
.kicker { font-size: 12px; font-weight: 800; letter-spacing: .12em; } /* taste-skill-ignore: 保留原型支柱标签。 */
.pillar-card h3 { font-family: var(--serif); font-size: 22px; font-weight: 900; margin: 6px 0; }
.num { font-size: 26px; font-weight: 900; font-family: var(--serif); }
.pillar-card p { margin: 6px 0 0; font-size: 13px; color: var(--ink-soft); }
.p-china .num, .p-china .kicker { color: var(--red); } .p-world .num, .p-world .kicker { color: var(--blue); } .p-original .num, .p-original .kicker { color: var(--green); } /* taste-skill-ignore: 保留原型支柱标签配色。 */
.catalogue { padding-block: 24px 56px; }
.cover-wall-section { padding-block: 24px 40px; }
.catalogue-band { border: var(--line); background: var(--blue); box-shadow: var(--shadow); /* taste-skill-ignore: 保留原型支柱与目录横幅硬阴影。 */ color: var(--paper-light); padding: 32px; display: flex; align-items: center; gap: 26px; flex-wrap: wrap; }
.copy { flex: 1 1 380px; }
.catalogue-band h2 { font-family: var(--serif); font-size: 26px; font-weight: 900; margin-bottom: 8px; }
.catalogue-band p { margin: 0; font-size: 15px; }
.catalogue-links { display: flex; flex-wrap: wrap; gap: 12px; }
.catalogue-band .button { background: var(--yellow); color: var(--ink); flex-shrink: 0; }
.research-shelf { padding-block: 8px 42px; }
.research-shelf > details { border: var(--line); background: var(--paper-light); padding: 16px 20px; }
.research-shelf summary { font-family: var(--serif); font-size: 20px; font-weight: 900; cursor: pointer; }
.research-shelf > details[open] summary { margin-bottom: 18px; padding-bottom: 12px; border-bottom: 2px dashed var(--ink); }
.research-shelf-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px 22px; margin-bottom: 20px; }
.research-shelf-heading h2 { margin-bottom: 5px; font-family: var(--serif); font-size: 29px; }
.research-shelf-heading p { margin: 0; color: var(--ink-soft); }
.research-document-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.research-document-list a { padding: 18px; border: var(--line); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型档案卡硬阴影。 */ text-decoration: none; }
.research-document-list span { color: var(--red); font-size: 13px; font-weight: 900; }
.research-document-list h3 { margin: 6px 0; font-family: var(--serif); font-size: 21px; }
.research-document-list p { color: var(--ink-soft); font-size: 14px; line-height: 1.7; }
.research-document-list b { font-size: 13px; line-height: 1.7; }
.footnote { padding-block: 8px 60px; }
.footnote p { max-width: 780px; font-size: 13px; color: var(--ink-soft); }
@media (max-width: 1000px) { .spec-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 900px) { .pillar-row { grid-template-columns: 1fr; } }
@media (max-width: 640px) { .music-page > .shell { width: min(calc(100% - 32px), var(--page-width)); } .spec-grid { grid-template-columns: 1fr; } .hero { padding-block: 40px 36px; } .hero h1 { font-size: clamp(34px, 10vw, 48px); } .catalogue-band { padding: 26px 22px; } .research-document-list { grid-template-columns: 1fr; } }
</style>
