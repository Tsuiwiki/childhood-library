/**
 * 2026-12-06 两批卡片重绘图里的二十六幅插画封面。
 *
 * 这些图片从用户给的两张重绘稿逐格裁出，单独放在 `web/public/covers-redrawn/`，
 * 既不覆盖 `design-demos/song-assets/` 的原有封面，也不改变 319 首歌曲宇宙。
 * 目前正式发布的 26 首歌全部换成了重绘插画。
 * 没有新插画的作品继续用原来的封面；编号只作卡片盒上的藏书号，不是采集状态。
 */
export interface RedrawnCover {
  title: string
  cardNo: string
  /** 站点根目录下的图片路径 */
  cover: string
  coverAlt: string
}

const covers: Record<string, RedrawnCover> = {
  'CN-C13': {
    title: '拔萝卜',
    cardNo: 'CN-013',
    cover: 'covers-redrawn/CN-C13.jpg',
    coverAlt: '《拔萝卜》重绘封面插画',
  },
  'CN-C05': {
    title: '采蘑菇的小姑娘',
    cardNo: 'CN-005',
    cover: 'covers-redrawn/CN-C05.jpg',
    coverAlt: '《采蘑菇的小姑娘》重绘封面插画',
  },
  'CN-N05': {
    title: '虫儿飞',
    cardNo: 'CN-N05',
    cover: 'covers-redrawn/CN-N05.jpg',
    coverAlt: '《虫儿飞》重绘封面插画',
  },
  'CN-C04': {
    title: '春天在哪里',
    cardNo: 'CN-004',
    cover: 'covers-redrawn/CN-C04.jpg',
    coverAlt: '《春天在哪里》重绘封面插画',
  },
  'CN-C16': {
    title: '嘀哩嘀哩',
    cardNo: 'CN-016',
    cover: 'covers-redrawn/CN-C16.jpg',
    coverAlt: '《嘀哩嘀哩》重绘封面插画',
  },
  'CN-C14': {
    title: '丢手绢',
    cardNo: 'CN-014',
    cover: 'covers-redrawn/CN-C14.jpg',
    coverAlt: '《丢手绢》重绘封面插画',
  },
  'CN-C07': {
    title: '读书郎',
    cardNo: 'CN-007',
    cover: 'covers-redrawn/CN-C07.jpg',
    coverAlt: '《读书郎》重绘封面插画',
  },
  'CN-C10': {
    title: '歌声与微笑',
    cardNo: 'CN-010',
    cover: 'covers-redrawn/CN-C10.jpg',
    coverAlt: '《歌声与微笑》重绘封面插画',
  },
  'CN-C12': {
    title: '快乐的节日',
    cardNo: 'CN-012',
    cover: 'covers-redrawn/CN-C12.jpg',
    coverAlt: '《快乐的节日》重绘封面插画',
  },
  'CN-C20': {
    title: '卖报歌',
    cardNo: 'CN-020',
    cover: 'covers-redrawn/CN-C20.jpg',
    coverAlt: '《卖报歌》重绘封面插画',
  },
  'CN-C01': {
    title: '让我们荡起双桨',
    cardNo: 'CN-001',
    cover: 'covers-redrawn/CN-C01.jpg',
    coverAlt: '《让我们荡起双桨》重绘封面插画',
  },
  'CN-C11': {
    title: '听妈妈讲那过去的事情',
    cardNo: 'CN-011',
    cover: 'covers-redrawn/CN-C11.jpg',
    coverAlt: '《听妈妈讲那过去的事情》重绘封面插画',
  },
  'CN-N02': {
    title: '童年',
    cardNo: 'CN-N02',
    cover: 'covers-redrawn/CN-N02.jpg',
    coverAlt: '《童年》重绘封面插画',
  },
  'CN-C17': {
    title: '娃哈哈',
    cardNo: 'CN-017',
    cover: 'covers-redrawn/CN-C17.jpg',
    coverAlt: '《娃哈哈》重绘封面插画',
  },
  'CN-C08': {
    title: '外婆的澎湖湾',
    cardNo: 'CN-008',
    cover: 'covers-redrawn/CN-C08.jpg',
    coverAlt: '《外婆的澎湖湾》重绘封面插画',
  },
  'CN-C18': {
    title: '我爱北京天安门',
    cardNo: 'CN-018',
    cover: 'covers-redrawn/CN-C18.jpg',
    coverAlt: '《我爱北京天安门》重绘封面插画',
  },
  'CN-C02': {
    title: '我们的田野',
    cardNo: 'CN-002',
    cover: 'covers-redrawn/CN-C02.jpg',
    coverAlt: '《我们的田野》重绘封面插画',
  },
  'CN-C09': {
    title: '小螺号',
    cardNo: 'CN-009',
    cover: 'covers-redrawn/CN-C09.jpg',
    coverAlt: '《小螺号》重绘封面插画',
  },
  'CN-N03': {
    title: '小毛驴',
    cardNo: 'CN-N03',
    cover: 'covers-redrawn/CN-N03.jpg',
    coverAlt: '《小毛驴》重绘封面插画',
  },
  'CN-C21': {
    title: '小小螺丝帽',
    cardNo: 'CN-021',
    cover: 'covers-redrawn/CN-C21.jpg',
    coverAlt: '《小小螺丝帽》重绘封面插画',
  },
  'CN-C15': {
    title: '小鸭子',
    cardNo: 'CN-015',
    cover: 'covers-redrawn/CN-C15.jpg',
    coverAlt: '《小鸭子》重绘封面插画',
  },
  'CN-C03': {
    title: '小燕子',
    cardNo: 'CN-003',
    cover: 'covers-redrawn/CN-C03.jpg',
    coverAlt: '《小燕子》重绘封面插画',
  },
  'CN-C06': {
    title: '一分钱',
    cardNo: 'CN-006',
    cover: 'covers-redrawn/CN-C06.jpg',
    coverAlt: '《一分钱》重绘封面插画',
  },
  'CN-C19': {
    title: '找朋友',
    cardNo: 'CN-019',
    cover: 'covers-redrawn/CN-C19.jpg',
    coverAlt: '《找朋友》重绘封面插画',
  },
  'EN-T03': {
    title: 'Row, Row, Row Your Boat',
    cardNo: 'EN-T03',
    cover: 'covers-redrawn/EN-T03.jpg',
    coverAlt: 'Row, Row, Row Your Boat 重绘封面插画',
  },
  'EN-T01': {
    title: 'Twinkle, Twinkle, Little Star',
    cardNo: 'EN-T01',
    cover: 'covers-redrawn/EN-T01.jpg',
    coverAlt: 'Twinkle, Twinkle, Little Star 重绘封面插画',
  },
}

export function redrawnCoverFor(id?: string): RedrawnCover | undefined {
  return id ? covers[id] : undefined
}

/**
 * 卡片右上角沿用重绘稿的编号写法：
 * `CN-C13` → `CN-013`，`CN-N05` / `EN-T03` 保持原样。
 * 目录专用的 `V1-` / `V4-` 编号不出现在读者卡片上。
 */
export function readerCardNo(id?: string): string | undefined {
  if (!id) return undefined
  const classic = /^CN-C(\d{1,2})$/.exec(id)
  if (classic) return `CN-${classic[1]!.padStart(3, '0')}`
  return /^(?:CN-N|EN-T)\d{2}$/.test(id) ? id : undefined
}
