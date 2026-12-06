<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  hallContent,
  hallGroups,
  hallRecords,
  hallStats,
  type ResearchHall,
  type ResearchRecord,
} from '@/research/library'

const props = defineProps<{ hall: ResearchHall }>()
const route = useRoute()
const query = ref('')
const group = ref('all')

const content = computed(() => hallContent[props.hall])
const groups = computed(() => hallGroups(props.hall))
const records = computed(() => hallRecords(props.hall))
const stats = computed(() => hallStats(props.hall))
const titleParts = computed(() => content.value.title.split(' · '))

/**
 * Reader-facing names for the collecting groups. The source data still uses
 * "版本线索 / 资产层" wording, which belongs to the research layer.
 */
const READER_GROUP_NAMES: Record<string, string> = {
  myth: '中国神话与传说',
  folk: '中国民间故事',
  'fable-cn': '中国寓言',
  'literature-cn': '中国儿童文学',
  'fairy-world': '世界经典童话',
  'folk-world': '世界民间故事',
  'fable-world': '世界寓言',
  'literature-world': '世界儿童文学',
  original: '当代原创',
  primer: '启蒙与蒙学',
  seasons: '自然与四季',
  childplay: '童趣与游戏',
  family: '思乡与亲情',
  pastoral: '田园与劳作',
  festival: '节令与风俗',
  farewell: '送别与友情',
  object: '咏物与言志',
  music: '诗词入乐',
  editions: '译注与朗诵',
}

/** One line per group, written for someone who only wants to browse. */
const READER_GROUP_BLURBS: Record<string, string> = {
  myth: '创世、治水、射日、嫦娥 —— 中国人从小听到大的那一批神话。',
  folk: '各地方、各民族传下来的故事，和日常生活里的聪明办法。',
  'fable-cn': '先秦书里那些几句话说清一件事的动物寓言。',
  'literature-cn': '近一百年里，中国人写给孩子们的书。',
  'fairy-world': '安徒生、格林和佩罗写下的那些故事。',
  'folk-world': '南亚、东亚、非洲和拉美各地流传的故事。',
  'fable-world': '伊索寓言那一路的短故事。',
  'literature-world': '幻想小说、儿童小说和长篇故事。',
  original: '我们正在找的新故事 —— 等你来讲。',
  primer: '短小、有画面、念得出来的启蒙诗，多是孩子的第一首诗。',
  seasons: '山水、节气、四季，写自然的诗。',
  childplay: '写小孩、写玩耍、写日常小景的诗。',
  family: '想家、想亲人、想写封信回家的诗。',
  pastoral: '种田、过日子、乡下的日子。',
  festival: '过年、清明、七夕、中秋 —— 跟着节日读的诗。',
  farewell: '送别朋友的诗，再大一点慢慢读。',
  object: '借一样东西，说自己的心气。',
  music: '这些古诗都被人谱过曲，我们在找各个版本。',
  editions: '注本、绘本、吟诵、童声朗诵和英译本 —— 诗的这些「另外的版本」。',
}

/**
 * The collecting note for every work, rewritten for a reader.
 *
 * The source `note` field is an editorial to-do ("原典篇目待核验",
 * "权利待核验"); the same fact is kept here, but phrased as something a
 * child or a parent would want to know. Every line is written by hand for
 * its own work - no keyword substitution.
 */
const READER_NOTES: Record<string, string> = {
  // ---- 中国神话与传说 ----
  'ST-001': '《淮南子》里的女娲补天，和孩子读的版本不太一样',
  'ST-002': '这是另一个故事，和《女娲补天》不是一回事',
  'ST-003': '《山海经》里的精卫，和现在流传的说法有几处不一样',
  'ST-004': '后羿和嫦娥是不是一家人，还得再查一查',
  'ST-005': '书上写的夸父，和给孩子讲的版本差得挺多',
  'ST-006': '盘古开天有好几种讲法，各自有各自的来历',
  'ST-007': '共工撞山的故事，可能还和别的古老说法连着',
  'ST-008': '中秋节听的那个嫦娥，和各地传下来的不太一样',
  'ST-009': '这和中国医药的老传说挨得很近，讲的时候要小心别讲混',
  'ST-010': '大禹治水算神话还是算历史，各家说法不一样',
  'ST-011': '这个故事既像寓言也像神话，怎么归还没定',
  'ST-012': '各地传法不同，七夕怎么过也各有讲究，讲给孩子听要挑一个版本',
  'ST-013': '民间传说和后来改成戏的版本，是两回事',
  'ST-014': '大人读的那一版有些情节不适合小孩，这里想另做一个讲法',
  'ST-015': '这故事是哪个地方传出来的、怎么传的，还得继续查',
  // ---- 中国民间故事 ----
  'ST-016': '这是哪里传下来的、怎么讲的，还得再查',
  'ST-017': '这里记的是老题材，和后来的动画电影不是一回事',
  'ST-018': '维吾尔族民间故事，不同译本讲法不一样',
  'ST-019': '侗族民间故事，具体来自哪里还没查清',
  'ST-020': '蒙古族民间故事，各个版本讲法略有不同',
  'ST-021': '最早是敦煌壁画上的故事，和后来的绘本、动画不一样',
  'ST-022': '各地版本不一样，谁来讲的这段故事也要查清',
  'ST-023': '后来整理出版的那一版，和最早口口相传的不太一样',
  'ST-024': '这是讲工匠的传说，鲁班本人是不是历史上真有这人，还得说清楚',
  'ST-025': '一整组聪明人的故事，各地版本很多',
  'ST-026': '讲生活智慧的故事，具体是哪儿传出来的还没查清',
  'ST-027': '和中国的「狼外婆」是同一类故事，得讲清楚它的来历',
  'ST-028': '和「狼外婆」是一个故事的不同讲法，先分开记着',
  'ST-029': '壮族民间故事，出处还没查清',
  'ST-030': '这是洪汛涛写的新故事，不是老传统；具体版本的版权也要弄清楚',
  // ---- 中国寓言 ----
  'ST-031': '原文出自先秦哪一篇、现在这版的注释是谁写的，都要查清',
  'ST-032': '古文原文和今天给孩子看的解释，是两回事',
  'ST-033': '改成好读版的那一稿、还有配图画的那一版，都另记',
  'ST-034': '这个故事可以有多种理解，不必只讲一个答案',
  'ST-035': '先秦哪本书里讲的这一段，还得再核一核',
  'ST-036': '这一则出自先秦哪一篇，也要核一核',
  'ST-037': '原文在哪一篇，还没核过',
  'ST-038': '出自先秦哪一篇，还没核过',
  'ST-039': '原文在哪一篇、原来怎么写的，还得核一核',
  'ST-040': '这则寓言出自哪一篇，还没核过',
  // ---- 中国儿童文学 ----
  'ST-041': '中国现代童话的开头之作；最早是哪一年出的、现在这版的版权还要查',
  'ST-042': '原书、后来的改编和影视版，是三样东西',
  'ST-043': '这一版的插图和文字是谁的、能不能用，还要查',
  'ST-044': '这是一本散文集，哪一版最适合给多小的孩子读，还没定',
  'ST-045': '具体版本和插图的版权还要查',
  'ST-046': '具体版本和作者现在的版权方还要查',
  'ST-047': '这是一个系列，一本一本单独记，版权也一本一本看',
  'ST-048': '要用哪一版的插画，还得查',
  'ST-049': '和同名的动画片、儿歌不是一回事',
  'ST-050': '现在流传的这版插图出自谁，还没查',
  'ST-051': '原书和后来的动画改编，要分开看',
  'ST-052': '这一版的插图版权还要查',
  'ST-053': '具体版本和版权还要查',
  'ST-054': '这是一部长篇，怎么分章节讲、适合多大的孩子读，还没定',
  'ST-055': '这里是洪汛涛那本具体的书，和前面「中国民间故事」组里的题材不是一回事',
  // ---- 世界经典童话 ----
  'ST-056': '原文、中文译本和孩子读的改写本，要分开记',
  'ST-057': '译本和配图画的那一版，版权还要查',
  'ST-058': '故事里有死亡和离别，讲给孩子听时要先想好怎么说',
  'ST-059': '原文和简化的改写差别挺大，要说清楚用的是哪一版',
  'ST-060': '这一版是谁译的、插画是谁画的，还要查',
  'ST-061': '译本和插画版本还要查',
  'ST-062': '结尾那部分，讲给孩子听需要斟酌',
  'ST-063': '篇幅长、情节也不简单，适合多大的孩子读还没定',
  'ST-064': '格林这一版和别的版本讲法不同，要分开',
  'ST-065': '故事里有吓人的情节，得配着孩子的心情讲',
  'ST-066': '可以和中国的「狼外婆」、佩罗那一版放在一起比较',
  'ST-067': '要读哪一版、哪一套插画，还没定',
  'ST-068': '和格林那一版是不同版本，先分开记',
  'ST-069': '和格林那一版是不同版本，要写清楚用的是哪一版',
  'ST-070': '译本和插图版本还要查',
  // ---- 世界民间故事 ----
  'ST-071': '用哪一本译本、怎么改成孩子能懂的版本，还要再找',
  'ST-072': '不同地区讲法不一样',
  'ST-073': '和《桃太郎》算是同一类小英雄的故事',
  'ST-074': '要优先从当地的文化机构和可信的采录资料里找',
  'ST-075': '原典、译本和改写本要分开核对',
  // ---- 世界寓言 ----
  'ST-076': '译本和注释的版权还要查',
  'ST-077': '不同国家有各自的版本',
  'ST-078': '译文和插图出自谁，还要查',
  'ST-079': '这个故事的道理可以有不同理解，不必只讲一个',
  'ST-080': '讲的道理不轻松，讲给孩子听要想好怎么说',
  // ---- 世界儿童文学 ----
  'ST-081': '原作、译本和插图版本要分开核对',
  'ST-082': '原作和后来的改编作品不是一回事',
  'ST-083': '原文、节选和改写本差别挺大',
  'ST-084': '故事里有离别，译本的版权还要查',
  'ST-085': '这部长篇要用哪一版，还没定',
  // ---- 当代原创（征集方向）----
  'ST-086': '想找一篇把中国节气讲给小孩听的新故事，还没找到合适的稿子',
  'ST-087': '想找一篇写城市清晨的新故事，孩子上学路上的那种',
  'ST-088': '想找一篇写爷爷奶奶的旧玩具的新故事',
  'ST-089': '想找一篇用方言念出来的新故事或童谣',
  'ST-090': '想找一篇像小孩自己写的自然观察笔记',
  'ST-091': '想找一篇写第一次上学那天的故事',
  'ST-092': '想找一篇写一家人一起做饭的故事',
  'ST-093': '想找一篇写夜里能听见的声音的故事',
  'ST-094': '想找一篇写少数民族小孩童年的故事，由本民族作者来讲更好',
  'ST-095': '想找一篇写给孩子长大以后看的信',
  'ST-096': '想找一篇里树会说话的新故事',
  'ST-097': '想找一篇写下雨天怎么玩的故事',
  'ST-098': '想找一篇写搬家那天的故事',
  'ST-099': '想找一篇写小孩照顾一株植物的故事',
  'ST-100': '想找一篇写晚上睡不着时在想什么的故事',
  // ---- 启蒙与蒙学 ----
  'PO-001': '诗的正文是一版，配的插画又是另一版，要分开',
  'PO-002': '大家现在念的是通行本，古代的写法有些地方不一样',
  'PO-003': '这首诗还有配曲的版本，可以一起听',
  'PO-004': '「悯农」有两首，这里是第一首',
  'PO-005': '关于作者是谁，历史上有些不同的说法',
  'PO-006': '我们只取其中一段，不是整首诗',
  // ---- 自然与四季 ----
  'PO-007': '画面感很强、对得又工整，很适合当作认自然的入门',
  'PO-008': '诗里的地名和当时的背景，孩子读到时需要解释',
  'PO-009': '题目里其实有送别，所以放在哪个专题都合适',
  'PO-010': '写的是秋天的山，和儿歌馆里的秋天主题正好呼应',
  'PO-011': '诗里的情绪比较孤单，讲给孩子听要想想怎么说',
  'PO-012': '一个「喜」字是全诗的题目，要讲讲农人对这场雨的期待',
  // ---- 童趣与游戏 ----
  'PO-013': '「儿童散学归来早」写的就是放学后去玩',
  'PO-014': '孩子追蝴蝶的那一段，很适合配画',
  'PO-015': '牧童和蝉，短短几句很有画面',
  'PO-016': '站在孩子的角度看的一首诗，可以和大人一起读',
  'PO-017': '小娃娃撑小船，句子很浅白好懂',
  'PO-018': '关于作者是谁，还要再核一核',
  // ---- 思乡与亲情 ----
  'PO-019': '这首诗有配曲的版本，可以一起听',
  'PO-020': '「乡音无改」那一句，可以带出方言和家乡的话题',
  'PO-021': '既是写思念家人，也是写重阳节，可以放在两个专题里',
  'PO-022': '那个改来改去的「绿」字，故事出处还得核实',
  'PO-023': '写的是寄家书那一幕，情绪是有层次的',
  'PO-024': '孩子捉蟋蟀那件事，和「童趣」那一组正好交叉',
  // ---- 田园与劳作 ----
  'PO-025': '我们只取其中一首，不是整组',
  'PO-026': '写的是农家待客的礼数',
  'PO-027': '这是一组诗，这里只挑一首',
  'PO-028': '里面提到的农活和东西，孩子可能不熟，要解释',
  'PO-029': '词牌的节奏和儿歌有点像，可以拿来比一比',
  'PO-030': '这是「悯农」的第二首，和启蒙那一首不是同一首',
  // ---- 节令与风俗 ----
  'PO-031': '写的是过年那天的风俗',
  'PO-032': '作者是谁和节俗的说法要分开看',
  'PO-033': '这个节日背后的老规矩，需要解释一下',
  'PO-034': '和七夕、牛郎织女的故事是连着的',
  'PO-035': '中秋那天的词，也有配曲的版本',
  'PO-036': '写的是元宵的灯火，和过节的记录一起看',
  // ---- 送别与友情 ----
  'PO-037': '送别的场景很浅白，适合当作入门',
  'PO-038': '诗里的地名和人物关系，要给孩子讲明白',
  'PO-039': '和音乐里的《阳关三叠》是同一个出处',
  'PO-040': '诗里的情绪不悲，讲的时候可以轻快些',
  'PO-041': '「一片冰心」是个典故，要解释一下',
  'PO-042': '篇幅长一些，适合当作独立阅读的第一首',
  // ---- 咏物与言志 ----
  'PO-043': '是借物写心志的，别急着归纳成一句道理',
  'PO-044': '本是题在画上的诗，配图的那一版另记',
  'PO-045': '和《咏鹅》一样，都是启蒙课里常见的篇目',
  'PO-046': '题画诗，各版配的画不一样',
  'PO-047': '我们只取一段；它既写离别又写草，两个专题都能放',
  'PO-048': '用了很夸张的写法，也得说说瀑布到底在哪',
  // ---- 诗词入乐（配曲版本线索）----
  'PO-049': '这一首有好几个配曲的版本在找',
  'PO-050': '这一首有好几个配曲的版本在找；不能拿某一版录音就当这首诗本身',
  'PO-051': '配曲版本在找，还要核对是哪一本出版物上的',
  'PO-052': '配曲版本在找，具体出在哪儿还要查',
  'PO-053': '配曲版本在找，新学堂歌那几段录音的版权也要弄清楚',
  'PO-054': '配曲版本在找，现代作曲和录音的版权要另行确认',
  // ---- 译注与朗诵（另一种版本）----
  'PO-055': '注释是另外一套内容；诗本身是公版，注释并不跟着一起开放',
  'PO-056': '画、版式、还有绘本里改写的文字，要分别登记',
  'PO-057': '和中国非遗网站上的采录能对上',
  'PO-058': '谁朗诵的、谁做的录音，权利要单独确认',
  'PO-059': '现代译本的版权和能授权的地区要单独确认',
  'PO-060': '版式设计本身也是要单独登记的一项',
}

/** Titles of the version leads and the open calls, phrased for a reader. */
const READER_TITLES: Record<string, string> = {
  'ST-086': '中国节气',
  'ST-087': '城市的早晨',
  'ST-088': '祖辈的玩具',
  'ST-089': '方言童谣',
  'ST-090': '自然观察笔记',
  'ST-091': '第一次上学',
  'ST-092': '和家人一起做饭',
  'ST-093': '夜里的声音',
  'ST-094': '少数民族童年',
  'ST-095': '写给未来的信',
  'ST-096': '会说话的树',
  'ST-097': '雨天游戏',
  'ST-098': '搬家那一天',
  'ST-099': '照顾一株植物',
  'ST-100': '睡不着的时候',
  'PO-049': '《春晓》的配曲版本',
  'PO-050': '《静夜思》的配曲版本',
  'PO-051': '《咏鹅》的配曲版本',
  'PO-052': '《悯农》的配曲版本',
  'PO-053': '《游子吟》的配曲版本',
  'PO-054': '《水调歌头》的配曲版本',
  'PO-055': '给孩子读的唐诗选注本',
  'PO-056': '儿童古诗绘本',
  'PO-057': '传统吟诵调',
  'PO-058': '童声朗诵',
  'PO-059': '古典诗词英译本',
  'PO-060': '注音大字版',
}

/**
 * An attribution is only shown when it names a person or a tradition.
 * "口传 / 典籍，原典出处待核验" is an editorial note, not a byline.
 */
const RESEARCH_ATTRIBUTION = /待核验|待创作者投稿|待逐条核验|待版本核验|版本 \/ 资产层|选题方向|口传|线索/

function attribution(record: ResearchRecord): string {
  const value = record.contributor.trim()
  if (!value || RESEARCH_ATTRIBUTION.test(value)) return ''
  return value
}

function readerNote(record: ResearchRecord): string {
  return READER_NOTES[record.id] ?? ''
}

function readerTitle(record: ResearchRecord): string {
  return READER_TITLES[record.id] ?? record.title
}

function groupName(id: string): string {
  return READER_GROUP_NAMES[id] ?? id
}

function groupBlurb(id: string): string {
  return READER_GROUP_BLURBS[id] ?? ''
}

/** A short label for the kind of entry, so a reader knows what to expect. */
function entryTag(record: ResearchRecord): string {
  if (record.isTopic) return '正在征集'
  if (record.group === 'editions') return '另一种版本'
  return ''
}

/**
 * Where the entry points to. Version leads that point at the research data
 * model have no reader-facing destination, so they get no link at all.
 */
interface EntryLink {
  href: string
  label: string
  external: boolean
}

function entryLink(record: ResearchRecord): EntryLink | null {
  if (record.isTopic) {
    return { href: record.sourceUrl, label: '投稿地址 ↗', external: true }
  }
  if (record.group === 'music') {
    return { href: '/music/specialties/classical', label: '去看配曲版本 →', external: false }
  }
  if (record.group === 'editions') return null
  if (/^https?:\/\//.test(record.sourceUrl)) {
    return { href: record.sourceUrl, label: '原典出处 ↗', external: true }
  }
  return null
}

const isStory = computed(() => props.hall === 'story')
const unit = computed(() => (isStory.value ? '个' : '首'))
const heroLead = computed(() => (isStory.value
  ? '这些故事正在收集原文，还没准备好讲给你听。'
  : '这些古诗正在收集原文，还没准备好念给你听。'))
const heroDesc = computed(() => (isStory.value
  ? `下面是我们在收的 ${stats.value.total} 个故事：它们出自哪本老书、哪个民族的嘴里，现在都写在下面。等原文找齐、版本核清，我们就一个一个讲给你听。`
  : `下面是我们在收的 ${stats.value.total} 首古诗：谁写的、写在什么年月，现在都写在下面。等版本核清，我们就一首一首念给你听。`))
const searchLabel = computed(() => (isStory.value ? '找故事' : '找古诗'))
const searchPlaceholder = computed(() => (isStory.value ? '例如：女娲补天、稻草人' : '例如：咏鹅、静夜思'))
const emptyTitle = computed(() => (isStory.value ? '没找到这个故事' : '没找到这首诗'))
const emptyHint = computed(() => (isStory.value
  ? `换个词试试，或者先看看全部 ${stats.value.total} 个故事。`
  : `换个词试试，或者先看看全部 ${stats.value.total} 首诗。`))

const ageSpan = computed(() => {
  const lows: number[] = []
  const highs: number[] = []
  for (const record of records.value) {
    const parts = record.ageBand.split(/[–-]/)
    const low = Number(parts[0])
    const high = Number(parts[1])
    if (Number.isFinite(low)) lows.push(low)
    if (Number.isFinite(high)) highs.push(high)
  }
  return `${Math.min(...lows)}–${Math.max(...highs)}`
})

const statCells = computed(() => [
  { value: String(stats.value.total), label: isStory.value ? '个故事' : '首古诗' },
  { value: String(stats.value.groups), label: '个题材' },
  { value: `${ageSpan.value} 岁`, label: '适合读' },
  {
    value: String(stats.value.special),
    label: isStory.value ? '个故事正在征集' : '种配套版本',
  },
])

function readerSearchText(record: ResearchRecord): string {
  return [
    record.id,
    readerTitle(record),
    record.groupName,
    attribution(record),
    readerNote(record),
  ].join(' ').normalize('NFKC').toLocaleLowerCase('zh-CN')
}

const filteredRecords = computed(() => {
  const needle = query.value.trim().normalize('NFKC').toLocaleLowerCase('zh-CN')
  return records.value.filter((record) => {
    const inGroup = group.value === 'all' || record.group === group.value
    return inGroup && (!needle || readerSearchText(record).includes(needle))
  })
})

const visibleGroups = computed(() => groups.value
  .map((item) => ({
    ...item,
    records: filteredRecords.value.filter((record) => record.group === item.id),
  }))
  .filter((item) => item.records.length > 0))

function resetFilters() {
  query.value = ''
  group.value = 'all'
}

watch(() => props.hall, resetFilters)
onMounted(() => {
  const requestedQuery = route.query.q
  const requestedGroup = route.query.group
  if (typeof requestedQuery === 'string') query.value = requestedQuery
  if (typeof requestedGroup === 'string' && groups.value.some((item) => item.id === requestedGroup)) group.value = requestedGroup
})
</script>

<template>
  <div class="research-hall">
    <section class="shell hero" aria-labelledby="page-title">
      <span class="eyebrow">{{ content.englishTitle }}</span>
      <h1 id="page-title">{{ titleParts[0] }}</h1>
      <p class="hero-tagline">{{ titleParts[1] }}</p>
      <p class="hero-lead">{{ heroLead }}</p>
      <p class="hero-desc">{{ heroDesc }}</p>
      <div class="hero-actions">
        <RouterLink class="button button-primary" to="/music">先去听儿歌 <span aria-hidden="true">→</span></RouterLink>
        <RouterLink class="button" to="/library">回到找歌</RouterLink>
      </div>
      <div class="stat-strip" aria-label="内容统计">
        <div v-for="cell in statCells" :key="cell.label" class="stat-cell"><b>{{ cell.value }}</b><span>{{ cell.label }}</span></div>
      </div>
    </section>

    <section class="shell toolbar" id="groups" aria-label="查找内容">
      <div class="toolbar-inner">
        <label :for="`${hall}-search`">{{ searchLabel }}</label>
        <input :id="`${hall}-search`" v-model="query" type="search" :placeholder="searchPlaceholder" autocomplete="off">
        <label :for="`${hall}-group`">题材</label>
        <select :id="`${hall}-group`" v-model="group">
          <option value="all">全部题材</option>
          <option v-for="item in groups" :key="item.id" :value="item.id">{{ groupName(item.id) }}</option>
        </select>
        <button v-if="query || group !== 'all'" class="reset" type="button" @click="resetFilters">清除筛选</button>
        <span class="result-count" role="status" aria-live="polite">显示 {{ filteredRecords.length }} / {{ stats.total }} {{ unit }}</span>
      </div>
      <nav class="group-nav" aria-label="题材快捷导航">
        <a v-for="item in groups" :key="item.id" :href="`#group-${item.id}`">{{ groupName(item.id) }}</a>
      </nav>
    </section>

    <section
      v-for="item in visibleGroups"
      :id="`group-${item.id}`"
      :key="item.id"
      class="shell group-section"
      :data-group-section="item.id"
    >
      <div class="group-head">
        <span class="no">{{ item.no }}</span>
        <h2>{{ groupName(item.id) }}</h2>
        <p>{{ groupBlurb(item.id) }}</p>
      </div>
      <ul class="tale-list">
        <li v-for="record in item.records" :key="record.id" class="tale-row" :data-record-id="record.id">
          <div class="tale-main">
            <h3 class="tale-title">
              {{ readerTitle(record) }}
              <span v-if="entryTag(record)" class="tale-tag">{{ entryTag(record) }}</span>
            </h3>
            <p class="tale-note">{{ readerNote(record) }}</p>
            <p class="tale-meta">
              <span>适读 {{ record.ageBand }} 岁</span>
              <span v-if="attribution(record)"> · {{ attribution(record) }}</span>
            </p>
          </div>
          <a
            v-if="entryLink(record)"
            class="tale-source"
            :href="entryLink(record)!.href"
            :target="entryLink(record)!.external ? '_blank' : undefined"
            :rel="entryLink(record)!.external ? 'noopener noreferrer' : undefined"
          >{{ entryLink(record)!.label }}</a>
          <span v-else class="tale-source is-muted">版本还在找</span>
        </li>
      </ul>
    </section>

    <section v-if="filteredRecords.length === 0" class="shell empty" aria-labelledby="empty-title">
      <h2 id="empty-title">{{ emptyTitle }}</h2>
      <p>{{ emptyHint }}</p>
      <button class="button button-primary" type="button" @click="resetFilters">看全部</button>
    </section>

    <footer class="reader-footer">
      <div class="shell">
        <p>这一页会跟着采集进展变 —— 原文还在核，暂不公开；等找齐了，这些{{ isStory ? '故事' : '诗' }}就会变成能读能念的样子。</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.hero { padding-block: 48px 26px; }
.eyebrow { font-size: 13px; font-weight: 900; letter-spacing: .18em; color: var(--blue); }
.hero h1 { font-family: var(--serif); font-size: clamp(40px, 5vw, 62px); font-weight: 900; line-height: 1.16; letter-spacing: -.04em; margin-bottom: 6px; }
.hero-tagline { font-family: var(--serif); font-size: clamp(19px, 2.4vw, 25px); color: var(--ink-soft); margin-bottom: 20px; }
.hero-lead { max-width: 720px; font-family: var(--serif); font-size: clamp(21px, 2.6vw, 28px); font-weight: 800; line-height: 1.6; margin-bottom: 12px; }
.hero-desc { max-width: 720px; font-size: 16px; line-height: 1.9; color: var(--ink-soft); margin-bottom: 22px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 14px; }
.stat-strip { display: grid; grid-template-columns: repeat(4, 1fr); border: var(--line); background: var(--paper-light); box-shadow: 5px 5px 0 var(--blue); /* taste-skill-ignore: 保留原型统计条硬阴影。 */ margin-top: 30px; }
.stat-cell { padding: 16px 18px; border-right: 2px solid var(--ink); }
.stat-cell:last-child { border-right: 0; }
.stat-cell b { display: block; font-family: var(--serif); font-size: 27px; font-weight: 900; line-height: 1.2; }
.stat-cell span { font-size: 12px; color: var(--ink-soft); }
.toolbar { padding-block: 26px 8px; scroll-margin-top: 104px; }
.toolbar-inner { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; padding: 14px 16px; border: var(--line); background: var(--paper-light); box-shadow: 4px 4px 0 var(--ink); /* taste-skill-ignore: 保留原型研究面板硬阴影。 */ }
.toolbar label { font-size: 13px; font-weight: 800; }
.toolbar input, .toolbar select { min-height: 44px; padding: 8px 12px; border: 2px solid var(--ink); background: var(--paper-light); font-size: 14px; }
.toolbar input { flex: 1 1 240px; min-width: 0; }
.result-count { margin-left: auto; font-size: 13px; font-weight: 800; }
.reset { min-height: 44px; padding: 6px 12px; border: 2px solid var(--ink); background: var(--yellow); font-size: 13px; font-weight: 800; }
.group-nav { padding-block: 16px 4px; display: flex; flex-wrap: wrap; gap: 8px; }
.group-nav a { padding: 6px 11px; border: 2px solid var(--ink); background: var(--paper-light); box-shadow: 2px 2px 0 var(--ink); /* taste-skill-ignore: 保留原型专题快捷链接硬阴影。 */ font-size: 12px; font-weight: 800; text-decoration: none; }
.group-nav a:hover { background: var(--yellow); }
.group-section { padding-block: 26px 12px; scroll-margin-top: 104px; }
.group-head { border-bottom: 2px dashed var(--ink); padding-bottom: 12px; margin-bottom: 4px; }
.no { font-size: 12px; font-weight: 900; letter-spacing: .12em; color: var(--blue); }
.group-head h2 { font-family: var(--serif); font-size: clamp(25px, 3vw, 32px); font-weight: 900; margin: 2px 0 6px; }
.group-head p { margin: 0; font-size: 14px; color: var(--ink-soft); max-width: 900px; }
.tale-list { list-style: none; margin: 0; padding: 0; }
.tale-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 4px 24px; padding: 16px 2px; border-bottom: 1px solid var(--line); }
.tale-title { font-family: var(--serif); font-size: 22px; font-weight: 900; line-height: 1.45; margin: 0 0 4px; }
.tale-tag { display: inline-block; margin-left: 8px; padding: 2px 8px; border: 2px solid var(--ink); background: var(--yellow); font-family: var(--sans); font-size: 11px; font-weight: 800; vertical-align: middle; }
.tale-note { margin: 0 0 6px; font-size: 15px; line-height: 1.75; color: #33322e; max-width: 72ch; }
.tale-meta { margin: 0; font-size: 12px; color: var(--ink-soft); }
.tale-source { align-self: center; font-size: 13px; font-weight: 900; text-underline-offset: 4px; white-space: nowrap; }
.tale-source.is-muted { color: var(--ink-soft); font-weight: 800; }
.empty { margin-block: 32px; padding: 32px; border: var(--line); background: var(--paper-light); box-shadow: var(--shadow); /* taste-skill-ignore: 保留原型空结果与状态模型硬阴影。 */ }
.empty h2 { font-family: var(--serif); }
.reader-footer { margin-top: 40px; padding-block: 26px 36px; border-top: var(--line); background: var(--ink); color: var(--paper-light); }
.reader-footer p { margin: 0; font-size: 14px; line-height: 1.8; }
@media (max-width: 760px) { .tale-row { grid-template-columns: 1fr; gap: 6px; } .tale-source { align-self: start; } }
@media (max-width: 640px) { .stat-strip { grid-template-columns: repeat(2, 1fr); } .stat-cell:nth-child(2) { border-right: 0; } .stat-cell:nth-child(-n+2) { border-bottom: 2px solid var(--ink); } .hero { padding-block: 34px 20px; } .hero h1 { font-size: clamp(34px, 10vw, 48px); } .result-count { margin-left: 0; width: 100%; } }
</style>
