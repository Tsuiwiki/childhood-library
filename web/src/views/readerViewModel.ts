/**
 * 读者层的视图模型。
 *
 * 放在 `views/` 而不是 `research/` —— 这是**视图模型**，不是知识层的一部分。
 * `research/` 是 data 分支的地盘，跨分支改它会撞车；这里只读它的导出。
 *
 * 它补两件读者层刻意不带、但界面确实要用的东西：
 *
 *  1. **读者措辞**：后台的「年代待考」在读者界面上叫「年代不详」。
 *  2. **播放用的轨道**：读者层不带音频文件，这里按歌号回取那条能听的版本。
 */
import type { AudioPlayerTrack } from '@/components/ClAudioPlayer.vue'
import { songBySlug } from '@/research/songKnowledge'

/**
 * 读者语言里的年代。
 *
 * 后台的「年代待考」是**我们**的用词 —— 说这首歌的年代我们还没查到。
 * 读者只知道「这首歌大概是什么时候」，所以那一格写「年代不详」。
 * 其余写法原样保留：「1955 年」「1980 年代」「1900—1948」一个字不动。
 *
 * 依据：视觉规范 v2.0 §00.4 / §05 分界表。
 */
export function readerEra(era: string | undefined): string {
  const trimmed = (era ?? '').trim()
  if (!trimmed || trimmed === '年代待考') return '年代不详'
  return trimmed
}

/**
 * 语种：由歌的编号前缀推导（EN 开头 → 英语，其余 → 中文）。
 *
 * ⚠️ 这是**推导**，不是数据字段 —— 视觉规范 v2.0 §A.2 事项 D 要求
 * data-universe 确认有没有例外，或干脆在数据层落一个 `language` 字段。
 * 在那之前，这里按前缀推导，推导不出来就什么都不显示（PRD §2.4）。
 */
export function readerLanguage(slug: string): string | undefined {
  if (/^EN-/i.test(slug)) return '英语'
  if (/^(CN|V\d)/i.test(slug)) return '中文'
  return undefined
}

/**
 * 把一首歌换成播放器要的轨道。
 *
 * 播放器上那两行小字写「谁唱的」和「多长 / 什么形式」，
 * **不写许可与核验状态** —— 那是后台的核验记录，不上读者界面。
 */
export function readerTrack(slug: string): AudioPlayerTrack | null {
  const song = songBySlug(slug)
  const version = song?.listening
  if (!song || !version) return null
  return {
    id: song.recording?.id ?? slug,
    title: song.title,
    source: `/audio/${version.file}`,
    kicker: version.attribution || version.kind,
    fileLabel: `${version.kind}${version.durationLabel ? ` · ${version.durationLabel}` : ''}`,
    kind: 'sample',
  }
}
