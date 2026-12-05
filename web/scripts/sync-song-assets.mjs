#!/usr/bin/env node
/**
 * 把 design-demos/song-assets/ 下的 SVG 同步到 web/public/song-assets/。
 *
 * 为什么需要这一步：站点用 assetUrl() 把封面 / 乐谱挂到站点根
 * （/song-assets/CN-C01-cover.svg），而 Vite 只把 web/public/ 原样拷进
 * dist/ 根。素材原本只躺在 design-demos/ 里，web/public/ 根本不存在，
 * 于是 105 张封面 + 14 份乐谱在站点上全是 404。
 *
 * 约定：
 *   - 只同步顶层 *.svg。design-demos/song-assets/ 里的 .musicxml 是谱源
 *     文本，不是站点资产，留在原地不动。
 *   - 幂等：内容一致就跳过，内容变了才覆盖（mtime 会被刷新）。
 *   - 源目录缺失 / 里面一个 SVG 都没有 → 直接报错退出，绝不静默跳过。
 *     静默跳过等于把 404 又藏回构建里，这正是本脚本要消灭的问题。
 *   - 目标目录里多出来的陈旧 SVG 会被清掉，避免删了源文件还留着旧副本。
 *
 * 只用 Node 内置模块，不引新依赖。predev / prebuild 会调用它。
 */

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptDir, '..', '..')
const sourceDir = resolve(repoRoot, 'design-demos', 'song-assets')
const targetDir = resolve(repoRoot, 'web', 'public', 'song-assets')

function fail(message) {
  console.error(`\n[sync-song-assets] 失败：${message}\n`)
  process.exit(1)
}

async function listSvgFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.svg'))
    .map((entry) => entry.name)
    .sort()
}

async function readIfExists(path) {
  try {
    return await readFile(path)
  } catch (error) {
    if (error && error.code === 'ENOENT') return null
    throw error
  }
}

async function main() {
  const relativeSource = relative(repoRoot, sourceDir).split('\\').join('/')
  const relativeTarget = relative(repoRoot, targetDir).split('\\').join('/')

  let sourceNames
  try {
    sourceNames = await listSvgFiles(sourceDir)
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      fail(
        `源目录不存在：${relativeSource}\n` +
          `  封面与乐谱必须先落在该目录，本脚本才会把它们接进构建。\n` +
          `  刻意报错而不是静默跳过 —— 静默跳过等于把站点上的 404 藏起来。`,
      )
    }
    throw error
  }

  if (sourceNames.length === 0) {
    fail(
      `源目录里没有任何 SVG：${relativeSource}\n` +
        `  预计 105 张封面 + 14 份乐谱 = 119 个文件。空目录同样视为接线失败。`,
    )
  }

  await mkdir(targetDir, { recursive: true })

  const sourceSet = new Set(sourceNames)
  let copied = 0
  let skipped = 0
  let pruned = 0

  for (const name of sourceNames) {
    const sourceBytes = await readFile(resolve(sourceDir, name))
    const targetBytes = await readIfExists(resolve(targetDir, name))
    if (targetBytes && targetBytes.equals(sourceBytes)) {
      skipped += 1
      continue
    }
    await writeFile(resolve(targetDir, name), sourceBytes)
    copied += 1
  }

  // 清掉源目录里已经没有的陈旧副本，保持目标目录是源目录的镜像。
  const stale = (await listSvgFiles(targetDir)).filter((name) => !sourceSet.has(name))
  for (const name of stale) {
    await rm(resolve(targetDir, name))
    pruned += 1
  }

  console.log(
    `[sync-song-assets] ${relativeSource} -> ${relativeTarget}\n` +
      `[sync-song-assets] 复制 ${copied} 个 · 内容一致跳过 ${skipped} 个 · 清理陈旧 ${pruned} 个 · 合计 ${sourceNames.length} 个 SVG`,
  )
}

main().catch((error) => {
  fail(error && error.stack ? error.stack : String(error))
})
