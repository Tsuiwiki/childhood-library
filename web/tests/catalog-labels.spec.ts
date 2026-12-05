import { describe, expect, it } from 'vitest'
import {
  STATUS_DIMENSIONS,
  WORK_TYPE_FILTERS,
  accessMethodLabel,
  publicationStatusLabel,
  qualityStatusLabel,
  researchStatusLabel,
  rightsStatusLabel,
  verificationStatusLabel,
  versionKindLabel,
  workTypeLabel,
} from '@/api/labels'

describe('catalogue Chinese labels', () => {
  it('translates the backend enum values into Chinese labels', () => {
    expect(workTypeLabel('song').label).toBe('歌曲')
    expect(workTypeLabel('nursery_rhyme').label).toBe('童谣')
    expect(researchStatusLabel('reviewed').label).toBe('已复核')
    expect(rightsStatusLabel('verified').label).toBe('权利已确认')
    expect(qualityStatusLabel('suitable').label).toBe('适合儿童')
    expect(accessMethodLabel('source_link').label).toBe('来源链接')
    expect(publicationStatusLabel('published').label).toBe('已发布')
    expect(verificationStatusLabel('checked').label).toBe('已核验')
    expect(versionKindLabel('modern_cover').label).toBe('当代翻唱')
  })

  it('falls back to a neutral Chinese label instead of leaking raw enum tokens', () => {
    expect(workTypeLabel('brand_new_type').label).toBe('状态未知')
    expect(workTypeLabel(null).label).toBe('状态未知')
    expect(workTypeLabel(undefined).label).toBe('状态未知')
    expect(workTypeLabel('').label).toBe('状态未知')
    expect(researchStatusLabel('brand_new_status')).toEqual({ label: '状态未知', tone: 'brown' })
  })

  it('keeps the five status dimensions independent and in gate order', () => {
    expect(STATUS_DIMENSIONS.map((dimension) => dimension.key)).toEqual([
      'research_status',
      'rights_status',
      'quality_status',
      'access_method',
      'publication_status',
    ])
    expect(new Set(STATUS_DIMENSIONS.map((dimension) => dimension.name)).size).toBe(5)
  })

  it('offers a filter chip for every work_type the catalogue API accepts', () => {
    expect(WORK_TYPE_FILTERS.map((filter) => filter.value)).toEqual([
      'all',
      'song',
      'nursery_rhyme',
      'folk_song',
      'instrumental',
      'original',
      'unknown',
    ])
    expect(WORK_TYPE_FILTERS.every((filter) => filter.label.trim().length > 0)).toBe(true)
  })
})
