import { describe, expect, it } from 'vitest'
import {
  defaultFilter,
  isDefaultFilter,
  sinceCutoff,
} from './engine-filters.ts'

describe('run filters', () => {
  it('default to failed runs nobody dismissed', () => {
    expect(defaultFilter()).toMatchObject({
      status: ['failed'],
      hideDismissed: true,
    })
    expect(isDefaultFilter(defaultFilter())).toBe(true)
    expect(isDefaultFilter({ ...defaultFilter(), status: [] })).toBe(false)
  })

  it('opens the time window at a cutoff before now, and none for any time', () => {
    const now = Date.parse('2026-11-22T12:00:00Z')
    expect(sinceCutoff('1h', now)).toBe(Date.parse('2026-11-22T11:00:00Z'))
    expect(sinceCutoff('7d', now)).toBe(Date.parse('2026-11-15T12:00:00Z'))
    expect(sinceCutoff('any', now)).toBe(0)
  })
})
