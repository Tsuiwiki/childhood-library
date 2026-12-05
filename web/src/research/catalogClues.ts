import catalogDocument from '../../../docs/CHINESE_CHILDRENS_SONGS_500_CATALOG.md?raw'

/**
 * The cross-volume highlights table in the 500-song catalogue document.
 *
 * Section 6 of docs/CHINESE_CHILDRENS_SONGS_500_CATALOG.md lists the songs that
 * are explicitly named in published reporting or institutional catalogues. Each
 * row records what the song *is* - its year context, its genre, its lyricist
 * and composer. That is exactly the "where did this song come from" material a
 * song page needs, so it is parsed straight out of the Markdown instead of
 * being copied into a second list that could drift.
 *
 * The third column is a research to-do. It stays in the data layer for
 * reference and is never rendered as content.
 */
export interface CatalogClue {
  title: string
  /** What the song is: year context, genre, occasion. */
  background: string
  /** Lyricist and composer, when the document names them. */
  credits?: string
  /** Creation year or decade, only when the document states one. */
  year?: string
  /** The research to-do column; kept for reference, never shown as content. */
  nextStep: string
  /** Line number of the row in the source Markdown, for independent review. */
  sourceLine: number
}

const SECTION_HEADING = /^##\s*6\./

function parseClueText(clue: string): { background: string; credits?: string; year?: string } {
  const parts = clue
    .split('；')
    .map((part) => part.trim())
    .filter(Boolean)
  const background = parts[0] ?? clue
  const credits = parts
    .slice(1)
    .filter((part) => /[词曲]/.test(part))
    .join('；')
  const match = background.match(/((?:1[89]|20)\d{2})\s*年(代)?/)
  const year = match ? (match[2] ? `${match[1]} 年代` : `${match[1]} 年`) : undefined
  return { background, credits: credits || undefined, year }
}

function parseClues(markdown: string): CatalogClue[] {
  const lines = markdown.split('\n')
  const start = lines.findIndex((line) => SECTION_HEADING.test(line))
  if (start < 0) return []

  const clues: CatalogClue[] = []
  let headerSeen = false
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (/^##\s/.test(line)) break
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    const cells = trimmed.split('|').slice(1, -1).map((cell) => cell.trim())
    if (cells.length < 3) continue
    if (cells[0] === '作品') {
      headerSeen = true
      continue
    }
    if (/^-+$/.test(cells[0])) continue
    if (!headerSeen) continue

    const title = cells[0]
    const parsed = parseClueText(cells[1])
    clues.push({
      title,
      ...parsed,
      nextStep: cells.slice(2).join(' '),
      sourceLine: index + 1,
    })
  }
  return clues
}

export const catalogClues: CatalogClue[] = parseClues(catalogDocument)

const clueByTitle = new Map(catalogClues.map((clue) => [clue.title, clue]))

export function clueForTitle(title: string): CatalogClue | undefined {
  return clueByTitle.get(title)
}

/** The public source the highlights table cites. */
export const catalogClueReferences = [
  { label: '上观新闻', url: 'https://www.shobserver.cn/wx/detail.do?id=116091' },
  { label: '文汇报', url: 'https://www.whb.cn/zhuzhan/xinwen/20181111/223922.html' },
  { label: '文化和旅游部', url: 'https://zwgk.mct.gov.cn/zfxxgkml/wysy/202012/t20201206_917741.html' },
]
