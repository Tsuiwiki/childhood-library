import { describe, expect, it } from 'vitest'
import sampleRecords from '../../design-demos/audio/samples.json'
import {
  statusesForVersion,
  validateResearchSamples,
  type ResearchSample,
} from '../src/research/samples'

describe('research sample integrity and rights states', () => {
  it('does not treat internal recordings as cleared for publication', () => {
    const sample = sampleRecords[0] as ResearchSample
    expect(statusesForVersion(sample)).toEqual({
      research_status: 'reviewed',
      rights_status: 'pending',
      quality_status: 'suitable',
      access_method: 'source_link',
      publication_status: 'draft',
    })
  })

  it('keeps generated audio distinct from a historical recording', () => {
    const sample = sampleRecords.find((item) => item.sampleType === 'generated') as ResearchSample
    expect(statusesForVersion(sample).quality_status).toBe('unreviewed')
    expect(statusesForVersion(sample).publication_status).toBe('draft')
    expect(sample.sampleType).toBe('generated')
  })

  it('rejects missing local assets and malformed source evidence', () => {
    const sample = structuredClone(sampleRecords[0]) as ResearchSample
    sample.file = 'missing.mp3'
    sample.sourcePage = 'not-a-url'
    const errors = validateResearchSamples([sample], (path) => path !== 'missing.mp3')
    expect(errors).toContain(`${sample.id}: missing asset missing.mp3`)
    expect(errors).toContain(`${sample.id}: invalid source URL`)
  })
})
