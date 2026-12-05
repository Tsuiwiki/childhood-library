/**
 * 封面构图簇（cover cluster）
 *
 * 位置：`web/src/data/coverClusters.ts`。
 * 刻意**不放** `web/src/research/` —— 那是数据聚合层（`songKnowledge` / `songState`）的地盘，
 * 同一个目录被并行编辑时最容易丢更新。这份表是视觉规范的可执行形式，不是数据聚合的产物。
 *
 * 背景：`design-demos/song-assets/` 下的 105 张封面不是 105 张各不相同的画，
 * 而是 **28 套几何构图 × 5 种品牌 accent 色** 的程序化变体（只有 CN-C01
 * 嵌了唯一一张原稿插画）。同一套构图最多重复 14 次。
 *
 * 这张表把「哪几张封面长得一样」固化下来，供封面墙按轮次打散排布使用：
 * 任意相邻两张必来自不同构图簇，同一构图簇的两次出现间隔 ≥ 8 张
 * （8 = 104 ÷ 13，是 14 张的最大簇能拿到的最优间距）。
 *
 * 数据来源：对每个 `*-cover.svg` 剥掉 `<text>` / `<title>` / `<desc>`、
 * 把 base64 图块与十六进制色值归一化后取 MD5，相同者归为一簇。
 * 重新生成方法见本文件末尾注释；**不要在运行时哈希 SVG**。
 *
 * 视觉规范出处：`docs/visual-spec-v1.html` v1.2 · 05 封面体系 · 规则 3
 * 用法：`import { interleaveByCoverCluster } from '@/data/coverClusters'`
 */

/** 封面 id（如 `CN-C01`）→ 构图簇号（1–28） */
export const COVER_CLUSTER: Record<string, number> = {
  // C01 · n=14
  'CN-C06': 1, 'CN-C12': 1, 'CN-C17': 1, 'CN-C18': 1, 'CN-C21': 1,
  'CN-N05': 1, 'CN-T07': 1, 'CN-T10': 1, 'CN-T11': 1, 'CN-T14': 1,
  'CN-T15': 1, 'CN-T16': 1, 'CN-T17': 1, 'CN-T18': 1,
  // C02 · n=7
  'CN-C15': 2, 'CN-C25': 2, 'CN-C29': 2, 'CN-N01': 2,
  'CN-N03': 2, 'CN-T03': 2, 'CN-T06': 2,
  // C03 · n=7
  'CN-C07': 3, 'CN-C11': 3, 'CN-C20': 3, 'CN-C23': 3,
  'CN-N02': 3, 'CN-T12': 3, 'CN-T20': 3,
  // C04 · n=7
  'CN-C13': 4, 'CN-C14': 4, 'CN-C19': 4, 'CN-C27': 4,
  'CN-T04': 4, 'CN-T05': 4, 'CN-T08': 4,
  // C05 · n=7
  'EN-M17': 5, 'EN-M18': 5, 'EN-M19': 5,
  'EN-T15': 5, 'EN-T17': 5, 'EN-T19': 5, 'EN-T21': 5,
  // C06 · n=6
  'CN-C02': 6, 'CN-C04': 6, 'CN-C05': 6, 'CN-C16': 6, 'CN-C22': 6, 'CN-C24': 6,
  // C07 · n=6
  'EN-M04': 7, 'EN-M06': 7, 'EN-T07': 7, 'EN-T10': 7, 'EN-T12': 7, 'EN-T13': 7,
  // C08 · n=5
  'EN-M08': 8, 'EN-T06': 8, 'EN-T18': 8, 'EN-T26': 8, 'EN-T30': 8,
  // C09 · n=5
  'EN-M05': 9, 'EN-M10': 9, 'EN-T04': 9, 'EN-T08': 9, 'EN-T20': 9,
  // C10 · n=5
  'EN-M11': 10, 'EN-M20': 10, 'EN-T05': 10, 'EN-T23': 10, 'EN-T29': 10,
  // C11 · n=4
  'CN-C30': 11, 'CN-N04': 11, 'CN-T02': 11, 'CN-T09': 11,
  // C12 · n=4
  'CN-C08': 12, 'CN-C09': 12, 'CN-T13': 12, 'CN-T19': 12,
  // C13 · n=4
  'EN-M03': 13, 'EN-M09': 13, 'EN-M16': 13, 'EN-T09': 13,
  // C14 · n=3
  'EN-M02': 14, 'EN-T14': 14, 'EN-T24': 14,
  // C15 · n=3
  'EN-M15': 15, 'EN-T22': 15, 'EN-T27': 15,
  // C16 · n=3
  'EN-M14': 16, 'EN-T11': 16, 'EN-T16': 16,
  // C17 · n=2
  'EN-M13': 17, 'EN-T25': 17,
  // C18 · n=2
  'EN-M01': 18, 'EN-T28': 18,
  // C19 · n=2
  'EN-M07': 19, 'EN-M12': 19,
  // C20–C28 · n=1
  'CN-C10': 20,
  'CN-T01': 21,
  'CN-C03': 22,
  'CN-C01': 23,
  'EN-T01': 24,
  'CN-C26': 25,
  'EN-T02': 26,
  'EN-T03': 27,
  'CN-C28': 28,
}

/** 构图簇总数 */
export const COVER_CLUSTER_COUNT = 28

/** 簇号 → 成员 id（升序） */
export const COVER_CLUSTER_MEMBERS: Record<number, string[]> = (() => {
  const table: Record<number, string[]> = {}
  for (const [id, cluster] of Object.entries(COVER_CLUSTER)) {
    const list = table[cluster]
    if (list) list.push(id)
    else table[cluster] = [id]
  }
  for (const list of Object.values(table)) list.sort()
  return table
})()

/** 取一张封面的构图簇号；未知封面返回 0（表示「没有可用簇」，调用方应原样保留） */
export function coverClusterOf(coverId: string): number {
  return COVER_CLUSTER[coverId] ?? 0
}

/**
 * 把一组封面 id 按「构图簇轮转」重排，让重复的构图摊得尽量开。
 *
 * 做法：**大簇先占偶数位**。把最大簇的 m 张封面放到
 * `round(j × (N-1) / (m-1))` 这些位置上（m = 14 时正好是 0, 8, 16, …, 104），
 * 再依次处理下一大的簇，落到还空着的、最接近目标位置的位置上。
 *
 * 两条保证（都可被 `web/tests/cover-clusters.spec.ts` 验证）：
 *
 *   1. **任意相邻两张来自不同构图簇。**
 *   2. **同一构图簇的任意两次出现间隔 ≥ 8 张。**
 *      这是**数学上的最优值**：最大簇有 14 张，13 个间隔要塞进 105 个位置，
 *      `104 ÷ 13 = 8`，所以 8 既是上界也是下界 —— 再大就排不下。
 *
 * ⚠️ 「重复」本身是数学必然：28 套构图撑 105 张封面。
 * 排布只能把重复**摊匀**，不能消灭它。要真正解决得增加构图数。
 * 缓解因素是同一套构图内部还有 4–5 种 accent 色变化，缩略图尺寸下不完全像同一张。
 *
 * @param ids 封面 id 数组（如 `CN-C01`）。不在簇表里的 id 保持相对顺序排在末尾。
 */
export function interleaveByCoverCluster(ids: string[]): string[] {
  const buckets = new Map<number, string[]>()
  const unknown: string[] = []
  for (const id of ids) {
    const cluster = coverClusterOf(id)
    if (cluster === 0) {
      unknown.push(id)
      continue
    }
    const bucket = buckets.get(cluster)
    if (bucket) bucket.push(id)
    else buckets.set(cluster, [id])
  }
  for (const list of buckets.values()) list.sort()

  const clustered = [...buckets.values()].reduce((sum, list) => sum + list.length, 0)
  const order = new Array<string | undefined>(clustered)
  const free: number[] = []
  for (let slot = 0; slot < clustered; slot += 1) free.push(slot)

  const clusters = [...buckets.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0] - b[0],
  )

  for (const [, bucket] of clusters) {
    const size = bucket.length
    const taken: number[] = []
    for (let index = 0; index < size; index += 1) {
      const target = size > 1 ? Math.round((index * (clustered - 1)) / (size - 1)) : 0
      let best = -1
      let bestDistance = Number.POSITIVE_INFINITY
      for (const slot of free) {
        if (taken.includes(slot)) continue
        const distance = Math.abs(slot - target)
        if (distance < bestDistance || (distance === bestDistance && slot < best)) {
          best = slot
          bestDistance = distance
        }
      }
      taken.push(best)
    }
    const slots = [...taken].sort((a, b) => a - b)
    slots.forEach((slot, index) => {
      order[slot] = bucket[index]
    })
    for (const slot of taken) {
      const at = free.indexOf(slot)
      if (at >= 0) free.splice(at, 1)
    }
  }

  const placed = order.filter((value): value is string => Boolean(value))
  return [...placed, ...unknown]
}

/*
 * 重新生成本表的方法（PowerShell，可直接跑）：
 *
 *   $dir='design-demos/song-assets'
 *   $groups=@{}
 *   Get-ChildItem $dir -Filter '*-cover.svg' | ForEach-Object {
 *     $t=Get-Content $_.FullName -Raw -Encoding UTF8
 *     $s=[regex]::Replace($t,'<text[\s\S]*?</text>','')
 *     $s=[regex]::Replace($s,'<title[\s\S]*?</title>','')
 *     $s=[regex]::Replace($s,'<desc[\s\S]*?</desc>','')
 *     $s=[regex]::Replace($s,'base64,[A-Za-z0-9+/=]+','base64,XXX')
 *     $s=[regex]::Replace($s,'#[0-9a-fA-F]{6}','#COLOR')
 *     $s=[regex]::Replace($s,'rotate\([^)]*\)','rotate()')
 *     $s=[regex]::Replace($s,'\s+',' ')
 *     $md5=[System.Security.Cryptography.MD5]::Create()
 *     $h=[System.BitConverter]::ToString($md5.ComputeHash(
 *         [System.Text.Encoding]::UTF8.GetBytes($s))).Replace('-','').Substring(0,8)
 *     $groups[$h]+=($_.BaseName -replace '-cover$','')
 *   }
 *
 * 实测结果：105 张 → 28 簇，簇容量 14 / 7 / 7 / 7 / 7 / 6 / 6 / 5 / 5 / 5 /
 * 4 / 4 / 4 / 3 / 3 / 3 / 2 / 2 / 2 / 1×9
 */
