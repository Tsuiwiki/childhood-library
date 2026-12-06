import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import ClCommandPalette, { type PaletteItem } from '../src/components/ClCommandPalette.vue'
import ClSongConstellation, { type StarSong } from '../src/components/ClSongConstellation.vue'
import ClSongCoverWall, { type CoverWallSong } from '../src/components/ClSongCoverWall.vue'
import { coverClusterOf } from '../src/data/coverClusters'

/*
 * Phase 3 三个新组件的行为测试。
 *
 * 只用组件自己的 props —— 不 import @/research/songState：
 * 那份常量表在 data-universe 的分支上，本分支 import 会直接构建失败。
 * 组件行为规格不依赖那张表，所以这里用 props 把行为钉死。
 */

const RouterLinkStub = {
  props: { to: { type: String, default: '' } },
  template: '<a class="router-link-stub" :href="to"><slot /></a>',
}

/*
 * @vue/test-utils 的 mount 默认不把组件挂进 document，节点上的 focus() 会是空操作。
 * 焦点相关的断言必须真的在文档里，所以统一挂到一个自己的宿主节点上，测完清掉。
 */
const hosts: HTMLElement[] = []

function host(): HTMLElement {
  const node = document.createElement('div')
  document.body.appendChild(node)
  hosts.push(node)
  return node
}

afterEach(() => {
  while (hosts.length) hosts.pop()?.remove()
  document.body.classList.remove('cl-palette-open')
})

const coverSongs: CoverWallSong[] = [
  {
    slug: 'CN-C01',
    title: '让我们荡起双桨',
    cover: 'song-assets/CN-C01-cover.svg',
    status: 'audible',
    era: '1955 年',
    region: '中国',
    specialty: '童年的歌',
  },
  {
    slug: 'CN-C02',
    title: '小白船',
    cover: 'song-assets/CN-C02-cover.svg',
    status: 'scored',
    era: '1900—1948',
  },
  {
    slug: 'CN-C03',
    title: '数鸭子',
    status: 'catalog',
    era: '1983 年',
  },
]

const starSongs: StarSong[] = [
  {
    slug: 'CN-C01',
    title: '让我们荡起双桨',
    year: 1955,
    status: 'audible',
    hasCover: true,
    specialty: '童年的歌',
    specialtyId: 'childhood',
  },
  {
    slug: 'CN-C02',
    title: '小白船',
    year: 1905,
    status: 'scored',
    hasCover: true,
    specialty: '大自然的歌',
    specialtyId: 'nature',
  },
  {
    slug: 'CN-C03',
    title: '数鸭子',
    year: 1983,
    status: 'catalog',
    hasCover: false,
    specialty: '游戏与伙伴',
    specialtyId: 'play',
  },
  {
    slug: 'CN-C04',
    title: '拔萝卜',
    status: 'catalog',
    hasCover: false,
  },
]

const paletteItems: PaletteItem[] = [
  { id: 'CN-C01', title: '让我们荡起双桨', subtitle: '中国', group: '可听', to: '/songs/CN-C01' },
  { id: 'CN-C02', title: '小白船', subtitle: '朝鲜族童谣', group: '有词谱' },
  { id: 'EN-M01', title: 'Twinkle Twinkle Little Star', subtitle: '英语地区' },
]

function mountWall(props: { songs?: CoverWallSong[]; columns?: number } = {}) {
  return mount(ClSongCoverWall, {
    props: { songs: coverSongs, ...props },
    global: { stubs: { RouterLink: RouterLinkStub } },
    attachTo: host(),
  })
}

function mountStars(props: { songs?: StarSong[] } = {}) {
  return mount(ClSongConstellation, { props: { songs: starSongs, ...props }, attachTo: host() })
}

function mountPalette(props: { open?: boolean; items?: PaletteItem[] } = {}) {
  return mount(ClCommandPalette, { props: { open: true, items: paletteItems, ...props }, attachTo: host() })
}

describe('ClSongCoverWall', () => {
  it('renders one card per song with the title in a heading', () => {
    const wrapper = mountWall()
    const cards = wrapper.findAll('.cl-cover-wall__card')
    expect(cards).toHaveLength(3)
    // 卡片按构图簇打散，顺序不等于传入顺序，所以按 slug 找。
    expect(wrapper.find('[data-slug="CN-C01"] .cl-cover-wall__song').text()).toBe('让我们荡起双桨')
    expect(wrapper.find('[data-slug="CN-C02"] .cl-cover-wall__song').text()).toBe('小白船')
    expect(wrapper.find('[data-slug="CN-C03"] .cl-cover-wall__song').text()).toBe('数鸭子')
  })

  it('serves covers from the site root, matching the assetUrl convention', () => {
    const wrapper = mountWall()
    const image = wrapper.find('[data-slug="CN-C01"] .cl-cover-wall__image')
    expect(image.attributes('src')).toBe('/song-assets/CN-C01-cover.svg')
    // 105 张里只有 CN-C01 嵌了原稿插画，其余是程序生成的几何小景 —— alt 说实话。
    expect(image.attributes('alt')).toBe('《让我们荡起双桨》封面 · 本站程序绘制的主题小景')
    expect(image.attributes('loading')).toBe('lazy')
  })

  it('labels the three material states in words, not only by dot', () => {
    const wrapper = mountWall()
    // 墙上只收有封面的歌，第三格是「有插画但还没有可播放录音」的那些，
    // 叫「仅目录」等于否认了它们的插画。
    expect(wrapper.find('[data-slug="CN-C01"] .cl-cover-wall__badge').text()).toBe('可听')
    expect(wrapper.find('[data-slug="CN-C02"] .cl-cover-wall__badge').text()).toBe('有词谱')
    expect(wrapper.find('[data-slug="CN-C03"] .cl-cover-wall__badge').text()).toBe('待采集')
  })

  it('uses the same dot vocabulary as the star map: solid / half / open', () => {
    const wrapper = mountWall()
    expect(wrapper.find('[data-slug="CN-C01"] .cl-cover-wall__status').classes()).toEqual(
      expect.arrayContaining(['is-audible']),
    )
    expect(wrapper.find('[data-slug="CN-C02"] .cl-cover-wall__status').classes()).toEqual(
      expect.arrayContaining(['is-scored']),
    )
    expect(wrapper.find('[data-slug="CN-C03"] .cl-cover-wall__status').classes()).toEqual(
      expect.arrayContaining(['is-catalog']),
    )
    // 三种状态都带点标，形状由 CSS 区分，不再是「有词谱=空心圈、仅目录=无点」。
    expect(wrapper.findAll('.cl-cover-wall__dot')).toHaveLength(3)
  })

  it('counts the total and every state from one traversal', () => {
    const wrapper = mountWall()
    const summary = wrapper.find('.cl-cover-wall__summary')
    expect(summary.attributes('role')).toBe('status')
    expect(summary.text()).toContain('共 3 首')
    expect(summary.text()).toContain('可听 1 首')
    expect(summary.text()).toContain('有词谱 1 首')
    expect(summary.text()).toContain('待采集 1 首')
  })

  it('flags a song whose cover has not been drawn yet', () => {
    const wrapper = mountWall()
    expect(wrapper.findAll('.cl-cover-wall__image')).toHaveLength(2)
    const pending = wrapper.find('.cl-cover-wall__pending')
    expect(pending.attributes('aria-label')).toBe('《数鸭子》封面待采集')
    expect(wrapper.find('.cl-cover-wall__summary').text()).toContain('封面待采集 1 首')
  })

  it('pins the desktop grid to four columns, never five to eight', () => {
    expect(mountWall().find('.cl-cover-wall__grid').attributes('style')).toContain('--cl-cover-wall-columns: 4')
    expect(mountWall({ columns: 8 }).find('.cl-cover-wall__grid').attributes('style')).toContain('--cl-cover-wall-columns: 4')
    expect(mountWall({ columns: 1 }).find('.cl-cover-wall__grid').attributes('style')).toContain('--cl-cover-wall-columns: 2')
    expect(mountWall({ columns: 3 }).find('.cl-cover-wall__grid').attributes('style')).toContain('--cl-cover-wall-columns: 3')
  })

  it('turns the title into a link only when the caller supplies a target', () => {
    const wrapper = mountWall({
      songs: [{ ...coverSongs[0], to: '/songs/CN-C01' }, coverSongs[1], coverSongs[2]],
    })
    const link = wrapper.find('.cl-cover-wall__link')
    expect(link.text()).toBe('让我们荡起双桨')
    expect(wrapper.find('.router-link-stub').attributes('href')).toBe('/songs/CN-C01')
  })

  it('says so when the wall is empty instead of rendering placeholder cards', () => {
    const wrapper = mountWall({ songs: [] })
    expect(wrapper.find('.cl-cover-wall__empty').exists()).toBe(true)
    expect(wrapper.findAll('.cl-cover-wall__card')).toHaveLength(0)
  })

  it('scatters the covers by composition cluster so neighbours never look alike', () => {
    const wrapper = mountWall()
    const rendered = wrapper.findAll('.cl-cover-wall__song').map((node) => node.text())
    expect(rendered).toHaveLength(3)
    const clusters = rendered.map((title) => {
      const song = coverSongs.find((item) => item.title === title)!
      return coverClusterOf(song.slug)
    })
    for (let i = 1; i < clusters.length; i += 1) {
      expect(clusters[i]).not.toBe(clusters[i - 1])
    }
  })
})

describe('ClSongConstellation', () => {
  it('never puts role="img" on the container, so the nodes stay reachable', () => {
    const wrapper = mountStars()
    expect(wrapper.find('.cl-constellation').attributes('role')).toBeUndefined()
    expect(wrapper.find('svg').attributes('role')).toBeUndefined()
    expect(wrapper.find('svg').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
    expect(wrapper.findAll('[role="option"]')).toHaveLength(4)
  })

  it('uses roving tabindex: exactly one node is in the tab order', () => {
    const wrapper = mountStars()
    const options = wrapper.findAll('[role="option"]')
    const tabbable = options.filter((node) => node.attributes('tabindex') === '0')
    expect(tabbable).toHaveLength(1)
    expect(options.filter((node) => node.attributes('tabindex') === '-1')).toHaveLength(3)
  })

  it('does not use aria-activedescendant on the star map', () => {
    const wrapper = mountStars()
    expect(wrapper.find('[aria-activedescendant]').exists()).toBe(false)
  })

  it('moves focus along the grid with the arrow keys and keeps aria-selected in step', async () => {
    const wrapper = mountStars()
    const options = wrapper.findAll('[role="option"]')
    // DOM 顺序按分段排：年代待考 → 1900—1948 → 1949—1999 → 2000—2015。
    const gapFirst = options[2]
    await gapFirst.trigger('keydown', { key: 'ArrowRight' })
    const moved = wrapper.findAll('[role="option"]')
    expect(document.activeElement).toBe(moved[3].element)
    expect(moved[3].attributes('aria-selected')).toBe('true')
    expect(moved[3].attributes('tabindex')).toBe('0')
    expect(moved[2].attributes('tabindex')).toBe('-1')
    expect(moved[2].attributes('aria-selected')).toBe('false')
  })

  it('does not move off the edge of a grid row', async () => {
    const wrapper = mountStars()
    const options = wrapper.findAll('[role="option"]')
    ;(options[2].element as HTMLElement).focus()
    await options[2].trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(options[2].element)
  })

  it('emits select on Enter and on click', async () => {
    const wrapper = mountStars()
    await wrapper.findAll('[role="option"]')[1].trigger('keydown', { key: 'Enter' })
    await wrapper.findAll('[role="option"]')[3].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['CN-C02'], ['CN-C03']])
  })

  it('reads the radius from cover presence, not from the state id', () => {
    const wrapper = mountStars()
    const options = wrapper.findAll('[role="option"]')
    // 有封面 = 半径 6px，半实描边 2px -> 外径 14px
    expect(options[1].attributes('style')).toContain('--dot-size: 14px')
    // 无封面 = 半径 4px，空心描边 2px -> 外径 10px
    expect(options[3].attributes('style')).toContain('--dot-size: 10px')
  })

  it('encodes audibility with fill, half fill and an open ring', () => {
    const wrapper = mountStars()
    const options = wrapper.findAll('[role="option"]')
    expect(options[0].attributes('style')).toContain('--dot-opacity: 1')
    expect(options[1].attributes('style')).toContain('--dot-opacity: 0.45')
    expect(options[1].attributes('style')).toContain('--dot-stroke-width: 2px')
    expect(options[3].attributes('style')).toContain('--dot-fill: none')
  })

  it('shows the four zones and the axis landmarks', () => {
    const wrapper = mountStars()
    const zones = wrapper.findAll('.cl-constellation__zone-label').map((node) => node.text())
    expect(zones).toEqual(['年代待考', '1900—1948', '1949—1999', '2000—2015'])
    const ticks = wrapper.findAll('.cl-constellation__tick').map((node) => node.text())
    expect(ticks).toEqual(['1900', '1920', '1940', '未成卷', '2000', '2020'])
  })

  it('counts the songs and the nodes from the same traversal', () => {
    const wrapper = mountStars()
    const caption = wrapper.find('.cl-constellation__caption').text()
    expect(caption).toContain('共 4 首')
    expect(caption).toContain('4 个节点')
    expect(caption).toContain('可听 1 首')
    expect(caption).toContain('有词谱 1 首')
    // 星图这一侧的第三格叫「暂不可听」，不叫「仅目录」。
    expect(caption).toContain('暂不可听 2 首')
    expect(caption).not.toContain('仅目录')
    expect(wrapper.findAll('[role="option"]')).toHaveLength(4)
  })

  it('names every specialty in the legend and says what a solid dot means', () => {
    const wrapper = mountStars()
    const legend = wrapper.find('.cl-constellation__legend').text()
    expect(legend).toContain('童年的歌')
    expect(legend).toContain('大自然的歌')
    expect(legend).toContain('游戏与伙伴')
    // 念白也是实心，所以图例不能只写「唱例」。
    expect(legend).toContain('实心 = 可听（唱例或念白）')
    expect(legend).not.toContain('仅目录')
  })
})

describe('ClCommandPalette', () => {
  it('renders nothing while it is closed', () => {
    const wrapper = mountPalette({ open: false })
    expect(wrapper.find('.cl-palette').exists()).toBe(false)
  })

  it('opens as a modal dialog and focuses the input', async () => {
    const wrapper = mountPalette({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    const dialog = wrapper.find('[role="dialog"]')
    expect(dialog.exists()).toBe(true)
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(wrapper.find('.cl-palette__input').element)
  })

  it('filters by title, subtitle and keywords, and ranks title prefixes first', async () => {
    const wrapper = mountPalette({ open: true })
    await flushPromises()
    const input = wrapper.find('.cl-palette__input')
    await input.setValue('儿歌')
    expect(wrapper.findAll('[role="option"]')).toHaveLength(0)
    await input.setValue('小')
    expect(wrapper.findAll('[role="option"]').map((node) => node.text())).toEqual([
      expect.stringContaining('小白船'),
    ])
  })

  it('marks the active option and points the combobox at it', async () => {
    const wrapper = mountPalette({ open: true })
    await flushPromises()
    const input = wrapper.find('.cl-palette__input')
    await input.trigger('keydown', { key: 'ArrowDown' })
    const options = wrapper.findAll('[role="option"]')
    expect(options[1].attributes('aria-selected')).toBe('true')
    expect(options[0].attributes('aria-selected')).toBe('false')
    expect(input.attributes('aria-activedescendant')).toBe(options[1].attributes('id'))
  })

  it('selects with Enter and closes with Escape', async () => {
    const wrapper = mountPalette({ open: true })
    await flushPromises()
    const input = wrapper.find('.cl-palette__input')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ id: 'CN-C01' })
    await input.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('offers the catalogue when nothing matches', async () => {
    const wrapper = mountPalette({ open: true })
    await flushPromises()
    await wrapper.find('.cl-palette__input').setValue('不存在的歌')
    expect(wrapper.find('.cl-palette__empty').text()).toContain('百年儿歌目录')
    expect(wrapper.find('.cl-palette__status').text()).toContain('匹配「不存在的歌」的 0 条记录')
  })
})
