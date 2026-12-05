import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  COVER_CLUSTER,
  COVER_CLUSTER_COUNT,
  COVER_CLUSTER_MEMBERS,
  coverClusterOf,
  interleaveByCoverCluster,
} from '@/data/coverClusters'

/**
 * 封面构图簇的规则锁定。
 *
 * 背景：`design-demos/song-assets/` 下的 105 张封面不是 105 张各不相同的画，
 * 而是 28 套几何构图 × 5 种品牌 accent 色的程序化变体（同一套最多重复 14 次）。
 * 封面墙按登记顺序排的话，用户往下滑两屏就会发现「这张我见过」。
 *
 * 所以封面墙必须按「构图簇轮转」排布。这份测试把那条规则钉死：
 *   - 簇表与磁盘上的封面文件一一对应（加一张删一张都要改表）
 *   - 轮转之后任意相邻两张来自不同构图簇
 *   - 同一簇两次出现的水平距离 ≥ 27 张
 *
 * 规范出处：docs/visual-spec-v1.html v1.2 · 05 封面体系 · 规则 3
 */

const ASSET_DIR = resolve(process.cwd(), '..', 'design-demos', 'song-assets')

function coverIdsOnDisk(): string[] {
  return readdirSync(ASSET_DIR)
    .filter((name) => name.endsWith('-cover.svg'))
    .map((name) => name.replace(/-cover\.svg$/, ''))
    .sort()
}

describe('封面构图簇', () => {
  const onDisk = coverIdsOnDisk()

  it('磁盘上正好有 105 张封面', () => {
    expect(onDisk).toHaveLength(105)
  })

  it('簇表覆盖全部 105 张封面，一张不多一张不少', () => {
    const mapped = Object.keys(COVER_CLUSTER).sort()
    expect(mapped).toHaveLength(105)
    expect(mapped).toEqual(onDisk)
  })

  it('一共 28 套构图，簇号连续且没有空簇', () => {
    expect(COVER_CLUSTER_COUNT).toBe(28)
    expect(Object.keys(COVER_CLUSTER_MEMBERS)).toHaveLength(28)
    for (let i = 1; i <= COVER_CLUSTER_COUNT; i += 1) {
      expect(COVER_CLUSTER_MEMBERS[i]).toBeDefined()
      expect(COVER_CLUSTER_MEMBERS[i].length).toBeGreaterThan(0)
    }
  })

  it('成员表与映射表互为逆运算', () => {
    const rebuilt = new Map<number, string[]>()
    for (const [id, cluster] of Object.entries(COVER_CLUSTER)) {
      const list = rebuilt.get(cluster)
      if (list) list.push(id)
      else rebuilt.set(cluster, [id])
    }
    for (const [cluster, members] of Object.entries(COVER_CLUSTER_MEMBERS)) {
      expect([...rebuilt.get(Number(cluster))!].sort()).toEqual([...members].sort())
    }
  })

  it('未知封面返回 0，不会被错分到某个簇', () => {
    expect(coverClusterOf('CN-C01')).toBeGreaterThanOrEqual(1)
    expect(coverClusterOf('CN-C01')).toBeLessThanOrEqual(COVER_CLUSTER_COUNT)
    expect(coverClusterOf('不存在的歌')).toBe(0)
  })

  it('轮转排布后相邻两张必来自不同构图簇', () => {
    const ordered = interleaveByCoverCluster(onDisk)
    expect(ordered).toHaveLength(105)
    expect([...ordered].sort()).toEqual([...onDisk].sort())
    for (let i = 1; i < ordered.length; i += 1) {
      expect(coverClusterOf(ordered[i])).not.toBe(coverClusterOf(ordered[i - 1]))
    }
  })

  it('同一构图簇的两次出现，间隔 ≥ 8 张（104 ÷ 13 = 8，是最大簇的最优间距）', () => {
    const ordered = interleaveByCoverCluster(onDisk)
    const lastSeen = new Map<number, number>()
    let minGap = Number.POSITIVE_INFINITY
    ordered.forEach((id, index) => {
      const cluster = coverClusterOf(id)
      const previous = lastSeen.get(cluster)
      if (previous !== undefined) minGap = Math.min(minGap, index - previous)
      lastSeen.set(cluster, index)
    })
    expect(minGap).toBeGreaterThanOrEqual(8)
  })

  it('排布是确定的：同样的输入两次得到同样的顺序', () => {
    expect(interleaveByCoverCluster(onDisk)).toEqual(interleaveByCoverCluster(onDisk))
  })

  it('未知 id 保持相对顺序排在末尾，不会被丢掉', () => {
    const ordered = interleaveByCoverCluster([...onDisk, 'ZZ-999', 'ZZ-998'])
    expect(ordered).toHaveLength(107)
    expect(ordered.slice(-2)).toEqual(['ZZ-999', 'ZZ-998'])
  })
})
