import { describe, expect, it } from 'vitest'
import {
  defaultFilter,
  inWindow,
  isDefaultFilter,
  sinceCutoff,
} from './engine-filters.ts'
import type { FlowRun } from './engine-types.ts'

describe('run filters', () => {
  it('default to failed runs nobody dismissed', () => {
    expect(defaultFilter()).toMatchObject({
      status: ['failed'],
      hideDismissed: true,
    })
    expect(isDefaultFilter(defaultFilter())).toBe(true)
    expect(isDefaultFilter({ ...defaultFilter(), status: [] })).toBe(false)
  })

  it('cuts runs at the time window', () => {
    const now = Date.parse('2026-11-22T12:00:00Z')
    const cutoff = sinceCutoff('1h', now)
    const run = (queuedAt: string) => ({ queuedAt }) as FlowRun
    expect(inWindow(run('2026-11-22T11:30:00Z'), cutoff)).toBe(true)
    expect(inWindow(run('2026-11-22T10:59:00Z'), cutoff)).toBe(false)
    expect(inWindow(run('2020-01-01T00:00:00Z'), sinceCutoff('any', now))).toBe(
      true,
    )
  })
})
