import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import SongView from '../src/views/SongView.vue'
import { createAppRouter } from '../src/router'
import { useAudioPlayer } from '../src/composables/useAudioPlayer'
import { playableSongs } from '../src/research/songKnowledge'
import { publishedSongs } from '../src/research/readerSongs'

// The six recordings whose published lyric text comes from a different
// rendition (a clip, an arrangement, or the same song under another title).
// Readers get one plain-language sentence about the difference, never the
// research trail behind it.
const VARIANT_SLUGS = ['CN-C16', 'CN-N02', 'CN-C08', 'CN-C09', 'CN-N03', 'CN-C21']

const RESEARCH_WORDS = /samples\.json|https?:\/\/|检索|采集|待核验|attribution|sourcePage|sha256|存疑标注|写入数据层/

describe('lyrics of the published songs', () => {
  it('gives every song that can actually be played real lyric lines', () => {
    expect(publishedSongs.length).toBe(27)
    expect(playableSongs.length).toBe(27)
    for (const song of playableSongs) {
      expect(song.lyrics?.length ?? 0, song.title).toBeGreaterThan(3)
      expect(song.lyricsTitle, song.title).toBeTruthy()
      for (const line of song.lyrics ?? []) {
        expect(line.trim(), song.title).toBe(line)
        expect(line.length, song.title).toBeGreaterThan(0)
      }
    }
  })

  it('keeps collection paperwork out of the reader-facing lyric notes', () => {
    for (const song of playableSongs) {
      expect(song.lyricsNote ?? '', song.title).not.toMatch(RESEARCH_WORDS)
      expect(song.lyricsTitle ?? '', song.title).not.toMatch(RESEARCH_WORDS)
    }
  })

  it('explains the six variant recordings in plain reader language', () => {
    for (const slug of VARIANT_SLUGS) {
      const song = playableSongs.find((item) => item.slug === slug)
      expect(song, slug).toBeDefined()
      expect(song!.lyricsNote, slug).toBeTruthy()
      expect(song!.lyricsNote!.length, slug).toBeLessThan(80)
    }
    const withNote = playableSongs.filter((song) => song.lyricsNote)
    expect(withNote.length).toBeGreaterThanOrEqual(VARIANT_SLUGS.length)
  })

  it('renders every line of a repetitive song and shows its version note', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    useAudioPlayer().closePlayer()

    const router = createAppRouter(createMemoryHistory())
    await router.push('/songs/CN-C16')
    await router.isReady()
    const wrapper = mount(SongView, { global: { plugins: [router] } })
    await flushPromises()

    const song = playableSongs.find((item) => item.slug === 'CN-C16')!
    expect(wrapper.findAll('.song-lyrics__lines p')).toHaveLength(song.lyrics!.length)
    expect(wrapper.find('.song-lyrics__note').text()).toContain('两个题名')
    expect(wrapper.text()).not.toMatch(RESEARCH_WORDS)
    wrapper.unmount()
  })
})
