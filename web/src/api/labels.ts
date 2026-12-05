/** Chinese labels for the catalogue enumerations returned by the backend API.
 *
 * Sources of truth:
 *   - work_type / pillar / verification_status / version_kind:
 *     app/models/enums.py L32-L52 (WorkType, Pillar), L118-L121
 *     (VerificationStatus), L179-L187 (RecordingKind).
 *   - the five independent status dimensions:
 *     app/domain/status.py L13-L48 (ResearchStatus, RightsStatus,
 *     QualityStatus, AccessMethod, PublicationStatus).
 *
 * The page must never echo a raw English enum to the reader. Unknown values
 * fall back to a neutral Chinese label so a newer backend value cannot leak
 * an unreadable token into the UI.
 */

export type CatalogTone = 'red' | 'yellow' | 'blue' | 'green' | 'brown'

export interface StatusLabel {
  /** Human-readable Chinese label shown on the page. */
  label: string
  /** Paper tone used by ClCard and the status chips. */
  tone: CatalogTone
}

const UNKNOWN_STATUS: StatusLabel = { label: '状态未知', tone: 'brown' }

function pick(table: Record<string, StatusLabel>, value: string | null | undefined): StatusLabel {
  if (!value) return UNKNOWN_STATUS
  return table[value] ?? UNKNOWN_STATUS
}

/** app/models/enums.py L32-L39 */
const WORK_TYPE: Record<string, StatusLabel> = {
  song: { label: '歌曲', tone: 'blue' },
  nursery_rhyme: { label: '童谣', tone: 'green' },
  folk_song: { label: '民歌', tone: 'brown' },
  instrumental: { label: '器乐曲', tone: 'yellow' },
  original: { label: '原创作品', tone: 'red' },
  unknown: { label: '待归类', tone: 'brown' },
}

/** app/models/enums.py L41-L46 */
const PILLAR: Record<string, StatusLabel> = {
  chinese_classic: { label: '中华经典', tone: 'red' },
  world_classic: { label: '世界经典', tone: 'blue' },
  original: { label: '本馆原创', tone: 'green' },
  pending: { label: '待归类', tone: 'brown' },
}

/** app/domain/status.py L13-L18 */
const RESEARCH_STATUS: Record<string, StatusLabel> = {
  discovered: { label: '已发现', tone: 'brown' },
  researching: { label: '研究中', tone: 'yellow' },
  reviewed: { label: '已复核', tone: 'green' },
  rejected: { label: '已否决', tone: 'red' },
}

/** app/domain/status.py L20-L26 */
const RIGHTS_STATUS: Record<string, StatusLabel> = {
  unknown: { label: '权利未知', tone: 'brown' },
  pending: { label: '权利待核', tone: 'yellow' },
  verified: { label: '权利已确认', tone: 'green' },
  restricted: { label: '受限使用', tone: 'red' },
  revoked: { label: '授权已撤回', tone: 'red' },
}

/** app/domain/status.py L28-L33 */
const QUALITY_STATUS: Record<string, StatusLabel> = {
  unreviewed: { label: '质量未评', tone: 'brown' },
  suitable: { label: '适合儿童', tone: 'green' },
  needs_context: { label: '需背景说明', tone: 'yellow' },
  unsuitable: { label: '不适合儿童', tone: 'red' },
}

/** app/domain/status.py L35-L41 */
const ACCESS_METHOD: Record<string, StatusLabel> = {
  none: { label: '暂无可用入口', tone: 'brown' },
  source_link: { label: '来源链接', tone: 'blue' },
  official_embed: { label: '官方嵌入', tone: 'blue' },
  licensed_media: { label: '已授权媒体', tone: 'green' },
  own_original: { label: '自有原创', tone: 'green' },
}

/** app/domain/status.py L43-L48 */
const PUBLICATION_STATUS: Record<string, StatusLabel> = {
  draft: { label: '草稿', tone: 'brown' },
  pending_review: { label: '待审核', tone: 'yellow' },
  approved: { label: '已批准', tone: 'blue' },
  published: { label: '已发布', tone: 'green' },
  withdrawn: { label: '已下线', tone: 'red' },
}

/** app/models/enums.py L118-L121 */
const VERIFICATION_STATUS: Record<string, StatusLabel> = {
  unchecked: { label: '未核验', tone: 'brown' },
  checked: { label: '已核验', tone: 'green' },
  disputed: { label: '存在争议', tone: 'red' },
}

/** app/models/enums.py L179-L187 */
const VERSION_KIND: Record<string, StatusLabel> = {
  historical_first: { label: '历史首录', tone: 'red' },
  field_recording: { label: '田野录音', tone: 'brown' },
  children_chorus: { label: '儿童合唱', tone: 'green' },
  modern_cover: { label: '当代翻唱', tone: 'blue' },
  instrumental: { label: '器乐演奏', tone: 'yellow' },
  animation: { label: '动画配唱', tone: 'blue' },
  other: { label: '其它版本', tone: 'brown' },
}

export function workTypeLabel(value: string | null | undefined): StatusLabel {
  return pick(WORK_TYPE, value)
}

export function pillarLabel(value: string | null | undefined): StatusLabel {
  return pick(PILLAR, value)
}

export function researchStatusLabel(value: string | null | undefined): StatusLabel {
  return pick(RESEARCH_STATUS, value)
}

export function rightsStatusLabel(value: string | null | undefined): StatusLabel {
  return pick(RIGHTS_STATUS, value)
}

export function qualityStatusLabel(value: string | null | undefined): StatusLabel {
  return pick(QUALITY_STATUS, value)
}

export function accessMethodLabel(value: string | null | undefined): StatusLabel {
  return pick(ACCESS_METHOD, value)
}

export function publicationStatusLabel(value: string | null | undefined): StatusLabel {
  return pick(PUBLICATION_STATUS, value)
}

export function verificationStatusLabel(value: string | null | undefined): StatusLabel {
  return pick(VERIFICATION_STATUS, value)
}

export function versionKindLabel(value: string | null | undefined): StatusLabel {
  return pick(VERSION_KIND, value)
}

/** The five dimensions the publication gate checks, in the order the gate reads
 * them. They stay independent: collapsing them into one badge would hide the
 * reason a work is still waiting. */
export interface StatusDimension {
  key: 'research_status' | 'rights_status' | 'quality_status' | 'access_method' | 'publication_status'
  name: string
  describe: (value: string) => StatusLabel
}

export const STATUS_DIMENSIONS: StatusDimension[] = [
  { key: 'research_status', name: '研究状态', describe: researchStatusLabel },
  { key: 'rights_status', name: '权利状态', describe: rightsStatusLabel },
  { key: 'quality_status', name: '质量状态', describe: qualityStatusLabel },
  { key: 'access_method', name: '访问方式', describe: accessMethodLabel },
  { key: 'publication_status', name: '发布状态', describe: publicationStatusLabel },
]

/** Filter chips for the catalogue list. The values are the raw work_type enum
 * because the API filters on them; only the labels are localised. */
export const WORK_TYPE_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部类别' },
  { value: 'song', label: '歌曲' },
  { value: 'nursery_rhyme', label: '童谣' },
  { value: 'folk_song', label: '民歌' },
  { value: 'instrumental', label: '器乐曲' },
  { value: 'original', label: '原创作品' },
  { value: 'unknown', label: '待归类' },
]
