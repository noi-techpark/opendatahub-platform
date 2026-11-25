import { describe, expect, it } from 'vitest'
import type { Binding } from '../../../composables/engine-types.ts'
import { english as t } from '../../../../test/english.ts'
import { triggerSummary, visibleLines } from './trigger.ts'

function binding(over: Partial<Binding>): Binding {
  return {
    id: 'b',
    scope: 'rule',
    flow: 'gtfs',
    params: {},
    schedule: null,
    enabled: true,
    version: 1,
    writtenBy: 'alice',
    writerKind: 'human',
    writtenAt: '2026-11-22T08:00:00Z',
    ...over,
  }
}

const gtfs = { name: 'gtfs', target: 'distribution' } as const

describe('triggerSummary', () => {
  it('names the schedule and who it applies to', () => {
    const summary = triggerSummary(
      t,
      gtfs,
      [
        binding({
          match: { standard: 'gtfs', nature: 'static' },
          schedule: { everySeconds: 86_400 },
        }),
      ],
      [],
    )
    expect(summary.lines).toEqual([
      'Every day, for every distribution (GTFS, Static)',
    ])
  })

  it('describes a rule without a match as every distribution', () => {
    const summary = triggerSummary(
      t,
      gtfs,
      [binding({ match: {}, schedule: { everySeconds: 900 } })],
      [],
    )
    expect(summary.lines).toEqual(['Every 15 minutes, for every distribution'])
  })

  it('ignores disabled, orphan, unscheduled and other flows bindings', () => {
    const summary = triggerSummary(
      t,
      gtfs,
      [
        binding({ enabled: false, schedule: { everySeconds: 60 } }),
        binding({ orphan: true, schedule: { everySeconds: 60 } }),
        binding({}),
        binding({ flow: 'netex', schedule: { everySeconds: 60 } }),
      ],
      [],
    )
    expect(summary.lines).toEqual(['Runs only when started by hand'])
  })

  it('folds overrides and adds the after-run trigger', () => {
    const summary = triggerSummary(
      t,
      { name: 'timeseries', target: 'distribution' },
      [
        binding({
          flow: 'timeseries',
          scope: 'distribution',
          distributionId: 'a.b',
          schedule: { everySeconds: 3_600 },
        }),
        binding({
          flow: 'timeseries',
          scope: 'distribution',
          distributionId: 'c.d',
          schedule: { everySeconds: 7_200 },
        }),
      ],
      ['content', 'probe'],
    )
    expect(summary.lines).toEqual([
      'Own schedule for 2 distributions',
      'After content or probe runs',
    ])
  })

  it('names a dataset binding and folds several', () => {
    const own = (datasetId: string, over: Partial<Binding> = {}) =>
      binding({
        flow: 'gtfs',
        scope: 'dataset',
        datasetId,
        schedule: { everySeconds: 3_600 },
        ...over,
      })
    expect(triggerSummary(t, gtfs, [own('museums')], []).lines).toEqual([
      'Every hour, for museums',
    ])
    expect(
      triggerSummary(
        t,
        gtfs,
        [own('museums', { match: { standard: 'gtfs' } })],
        [],
      ).lines,
    ).toEqual(['Every hour, for museums · GTFS only'])
    expect(
      triggerSummary(t, gtfs, [own('museums'), own('parking')], []).lines,
    ).toEqual(['Own schedule for 2 datasets'])
  })

  it('reads catalog and dataset flows', () => {
    expect(
      triggerSummary(
        t,
        { name: 'projection', target: 'dataset' },
        [
          binding({
            flow: 'projection',
            scope: 'all',
            schedule: { everySeconds: 3_600 },
          }),
        ],
        [],
      ).lines,
    ).toEqual(['Every hour, for every dataset'])
  })

  it('reports the next run a binding of the flow queues, ignoring paused ones', () => {
    const fires = (over: Partial<Binding>) =>
      binding({
        schedule: { everySeconds: 60 },
        nextRunAt: '2026-11-22T12:15:00Z',
        ...over,
      })
    const summary = triggerSummary(
      t,
      gtfs,
      [
        fires({ id: 'a', nextRunAt: '2026-11-22T13:00:00Z' }),
        fires({ id: 'b', nextRunAt: '2026-11-22T12:30:00Z' }),
        fires({
          id: 'c',
          nextRunAt: '2026-11-22T12:00:00Z',
          paused: { key: 'binding:c' } as Binding['paused'],
        }),
        fires({ id: 'd', flow: 'netex', nextRunAt: '2026-11-22T11:00:00Z' }),
      ],
      [],
    )
    expect(summary.nextAt).toBe('2026-11-22T12:30:00Z')
  })

  it('shows three lines at most, counting the overflow', () => {
    const lines = ['a', 'b', 'c', 'd', 'e']
    expect(visibleLines({ lines })).toEqual({
      shown: ['a', 'b'],
      hidden: 3,
    })
    expect(visibleLines({ lines: ['a', 'b', 'c'] }).hidden).toBe(0)
  })
})
