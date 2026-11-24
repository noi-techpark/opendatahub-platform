import { describe, expect, it } from 'vitest'
import {
  defaultFilter,
  filterFromQuery,
  filterToQuery,
  inWindow,
  isDefaultFilter,
  sinceCutoff,
} from './engine-filters.ts'
import type { FlowRun } from './engine-types.ts'

describe('run filters', () => {
  it('default to failed runs nobody dismissed', () => {
    expect(filterFromQuery({})).toEqual(defaultFilter())
    expect(defaultFilter()).toMatchObject({
      status: ['failed'],
      hideDismissed: true,
    })
  })

  it('round-trip through the route query, including "all runs"', () => {
    const filter = {
      flow: 'content',
      distributionId: 'museums.pois',
      datasetId: 'museums',
      trigger: 'schedule' as const,
      status: ['failed', 'cancelled'] as const,
      hideDismissed: false,
      since: '24h' as const,
    }
    const query = filterToQuery({ ...filter, status: [...filter.status] })
    expect(filterFromQuery(query as Record<string, string>)).toEqual({
      ...filter,
      status: [...filter.status],
    })
    const everything = { ...defaultFilter(), status: [], hideDismissed: false }
    const back = filterFromQuery(
      filterToQuery(everything) as Record<string, string>,
    )
    expect(back).toEqual(everything)
    expect(isDefaultFilter(back)).toBe(false)
  })

  it('ignores unknown statuses and presets', () => {
    expect(
      filterFromQuery({
        status: 'failed,bogus',
        since: 'forever',
        trigger: 'bogus',
        dismissed: 'all',
      }),
    ).toMatchObject({
      status: ['failed'],
      since: 'any',
      trigger: '',
      hideDismissed: false,
    })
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
