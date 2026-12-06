/**
 * 把知识层的歌映射成 Phase 3 组件要的 props。
 *
 * 放在 `views/` 而不是 `research/`：这是**视图模型**，不是知识层的一部分。
 * `research/` 是 data 分支的地盘，跨分支改它会撞车 —— 这里只读它的导出。
 */
import type { SongKnowledge } from '@/research/songKnowledge'
import { songEra } from '@/research/songKnowledge'

/** 三种可听性：可听 / 有词有谱 / 暂不可听 */
export type SongAudibility = 'audible' | 'scored' | 'catalog'

/**
 * 判定顺序 —— 只用 `songKnowledge` 已经有的字段，不另写一套判据：
 *
 * 1. `listening` 是「读者真的能听到的那一版」。只有程序合成音或无旋律念白时
 *    它是 undefined，所以这一条就是「可听」。
 * 2. 有词**且**有谱 —— 内容完整，但暂时还没有能播的音频。
 * 3. 其余 —— 暂时听不到。
 *
 * 8 态词表（`songState.ts`）落地后，这个函数改读那张表，调用方不用动。
 */
export function songAudibility(song: SongKnowledge): SongAudibility {
  if (song.listening) return 'audible'
  if (song.lyrics?.length && song.score) return 'scored'
  return 'catalog'
}

/** 星图上的一首歌落在哪一段，以及那个位置该写什么字。 */
export interface SongAxisPlacement {
  /**
   * 落位年。决定落进哪一段：
   * 确切年 → 年代档 → 卷年代 → 都没有（undefined，落年代待考轨道）。
   */
  year?: number
  /**
   * 显示用的年代文字，**原样**用数据里的写法 —— 「1955 年」「1980 年代」
   * 「1900—1948」。不加工：十年档不能被写成「1980 年」，卷年代不能被写成
   * 一个中点年份。
   */
  label: string
}

const EXACT_YEAR = /^(\d{4})\s*年$/
const DECADE = /^(\d{4})\s*年代$/
const ERA_RANGE = /^(\d{4})\s*[—–\-~至]\s*(\d{4})$/

/**
 * 星图的落位（规范 v1.3 §02「年代分段判定」）。
 *
 * 判定顺序与知识层的 `songEra()` 完全一致 —— 规范那句「判定顺序与 songEra()
 * 一致」就是指这个函数：
 *
 * 1. **确切创作年**（目录亮点表 `clue.year` → 策展 note 里的年）—— 落到对应年代段。
 * 2. **年代档**（「1980 年代」这样的十年档）—— 不是确切年，但也不是没有年份；
 *    取档的中点落位，落在哪一段仍由它自己决定。
 * 3. **卷年代**（第一卷 1900—1948 / 第四卷 2000—2015）—— 取区间中点落位。
 * 4. 都没有 → **年代待考轨道**。
 *
 * 第 1 步和第 3 步之间差的就是那 7 首歌（规范 §02 的对照表）：它们没有书目
 * 条目（卷年代口径记「年代待考」），却有确切创作年或年代档，所以页面上看到
 * 的落点跟透视表 `era_segment` 列不一样。两套口径都是真的，只是问的问题不同。
 */
export function songAxisPlacement(song: SongKnowledge): SongAxisPlacement {
  const label = songEra(song).trim()

  const exact = EXACT_YEAR.exec(label)
  if (exact) return { year: Number(exact[1]), label }

  const decade = DECADE.exec(label)
  if (decade) {
    const start = Number(decade[1])
    // 十年档取中点（1980 年代 → 1984/1985 之间），和卷年代取区间中点同一口径。
    return { year: Math.round((start + start + 9) / 2), label }
  }

  const era = ERA_RANGE.exec(label)
  if (era) {
    const start = Number(era[1])
    const end = Number(era[2])
    return { year: Math.round((start + end) / 2), label }
  }

  return { label: '年代待考' }
}

/**
 * 8 个专题的**夜间档**色 —— 星图是暗面板，用 `--spec-*-night` 这一档
 * （纸面档那组在 #141a2e 上过不了对比度）。
 *
 * 值与 `web/src/styles/tokens.css` 的 `--spec-*-night` 逐条对应；
 * 令牌改了这里要跟着改（组件里的 fallback 也是同一组字面值）。
 */
export const SPECIALTY_NIGHT_COLORS: Record<string, string> = {
  childhood: '#ff7a63',
  nature: '#a2cc5f',
  play: '#f7ce56',
  lullaby: '#7fa6ef',
  classical: '#d3a273',
  world: '#64c5bc',
  forgotten: '#b096dd',
  original: '#f2899f',
}
