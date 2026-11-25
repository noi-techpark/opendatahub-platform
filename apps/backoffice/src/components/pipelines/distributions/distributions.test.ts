import { describe, expect, it } from 'vitest'
import { english as t } from '../../../../test/english.ts'
import type { DistributionSummary } from '../../../api/types.ts'
import type {
  Binding,
  EffectiveFlow,
  Flow,
  Pause,
} from '../../../composables/engine-types.ts'
import {
  decidedBy,
  distributionCount,
  emptyFilter,
  filterFromQuery,
  filterToQuery,
  heldBy,
  matchesRow,
  nextRunOf,
  sortRows,
  upcomingRuns,
  type DistributionRow,
} from './distributions.ts'

function summary(id: string, extra: Partial<DistributionSummary> = {}) {
  return {
    id,
    datasetId: id.split('.')[0],
    title: { en: `Title of ${id}` },
    standard: { name: 'gtfs' },
    nature: 'static',
    lifecycle: 'supported',
    ...extra,
  } as DistributionSummary
}

function effective(flow: string, extra: Partial<EffectiveFlow> = {}) {
  return {
    flow,
    pinned: false,
    params: {},
    bindingIds: ['rule.x'],
    ...extra,
  } as EffectiveFlow
}

function row(
  id: string,
  flows: EffectiveFlow[] | undefined,
  extra: Partial<DistributionRow> = {},
): DistributionRow {
  return {
    summary: summary(id),
    state: flows ? 'ready' : 'pending',
    ...(flows
      ? {
          resolved: {
            distributionId: id,
            standard: 'gtfs',
            nature: 'static',
            lifecycle: 'supported',
            flows,
          },
        }
      : {}),
    ...extra,
  }
}

const none: Pause[] = []

describe('filters in the address', () => {
  it('round-trips every field and leaves the defaults out', () => {
    const filter = {
      q: 'park',
      standard: 'gtfs',
      nature: 'realtime' as const,
      flow: 'probe',
      status: 'failed' as const,
      pausedOnly: true,
      withoutFlows: true,
      sort: 'next' as const,
    }
    expect(filterFromQuery(filterToQuery(filter) as never)).toEqual(filter)
    expect(filterToQuery(emptyFilter())).toEqual({})
  })

  it('ignores a nature or status it does not know', () => {
    expect(
      filterFromQuery({ nature: 'weird', status: 'odd', sort: 'x' }),
    ).toEqual(emptyFilter())
  })
})

describe('matching rows', () => {
  const rows = [
    row('a.one', [
      effective('probe', { lastRun: { id: 'r1', status: 'failed' } }),
    ]),
    row('b.two', [effective('content', { pausedBy: 'global' })]),
    row('c.three', []),
    row('d.four', undefined),
    row('e.five', undefined, { state: 'error', message: 'boom' }),
  ]
  const ids = (filter: Partial<ReturnType<typeof emptyFilter>>) =>
    rows
      .filter((item) => matchesRow(item, { ...emptyFilter(), ...filter }, none))
      .map((item) => item.summary.id)

  it('searches the id, the dataset and the title', () => {
    expect(ids({ q: 'THREE' })).toEqual(['c.three'])
    expect(ids({ q: 'title of d' })).toEqual(['d.four'])
  })

  it('keeps unresolved rows only until a filter needs what the engine says', () => {
    expect(ids({})).toHaveLength(5)
    expect(ids({ flow: 'probe' })).toEqual(['a.one'])
    expect(ids({ status: 'failed' })).toEqual(['a.one'])
    expect(ids({ status: 'none' })).toEqual(['b.two'])
    expect(ids({ withoutFlows: true })).toEqual(['c.three'])
  })

  it('finds paused distributions by a held flow or by the global pause', () => {
    expect(ids({ pausedOnly: true })).toEqual(['b.two'])
    const global = [{ key: 'global', scope: 'global' }] as Pause[]
    expect(
      matchesRow(rows[2]!, { ...emptyFilter(), pausedOnly: true }, global),
    ).toBe(true)
  })

  it('shows a resolution error next to the flow-free filters only', () => {
    expect(ids({ pausedOnly: true })).not.toContain('e.five')
    expect(ids({ flow: 'probe' })).not.toContain('e.five')
    expect(ids({ nature: 'static' })).toContain('e.five')
  })
})

describe('sorting', () => {
  const soon = '2026-11-22T12:15:00Z'
  const later = '2026-11-22T18:00:00Z'
  const rows = [
    row('c', [effective('probe')]),
    row('b', [effective('probe', { nextRunAt: later })]),
    row('a', [effective('probe', { nextRunAt: soon })]),
  ]

  it('orders by id by default and by the soonest run on request', () => {
    expect(
      sortRows(rows, emptyFilter()).map((item) => item.summary.id),
    ).toEqual(['a', 'b', 'c'])
    expect(
      sortRows(rows, { ...emptyFilter(), sort: 'next' }).map(
        (item) => item.summary.id,
      ),
    ).toEqual(['a', 'b', 'c'])
    const reversed = [
      row('z', [effective('probe', { nextRunAt: soon })]),
      row('a', [effective('probe', { nextRunAt: later })]),
      row('m', [effective('probe')]),
    ]
    expect(
      sortRows(reversed, { ...emptyFilter(), sort: 'next' }).map(
        (item) => item.summary.id,
      ),
    ).toEqual(['z', 'a', 'm'])
  })

  it('ignores the next run of a flow that cannot run', () => {
    expect(
      nextRunOf([effective('probe', { nextRunAt: soon, error: 'no' })]),
    ).toBeUndefined()
  })
})

describe('what decided a flow', () => {
  const rule = {
    id: 'rule.probe.any.any',
    scope: 'rule',
    match: { standard: 'gtfs' },
  } as Binding

  it('reads the most specific binding from the list', () => {
    const item = effective('probe', {
      bindingIds: ['rule.probe.any.any', 'distribution.probe.a.one'],
      winningBindingId: 'distribution.probe.a.one',
    })
    expect(decidedBy(t, item, [rule])).toMatchObject({
      id: 'distribution.probe.a.one',
      scope: 'distribution',
      label: 'a.one · own schedule',
    })
    expect(
      decidedBy(t, effective('probe', { bindingIds: [rule.id] }), [rule]),
    ).toMatchObject({ scope: 'rule', label: 'Every distribution (GTFS)' })
  })

  it('reads a dataset binding that wins, from the list or from its id', () => {
    const own = {
      id: 'dataset.probe.a.any.any',
      scope: 'dataset',
      datasetId: 'a',
      match: {},
    } as Binding
    const item = effective('probe', {
      bindingIds: ['rule.probe.any.any', own.id],
      winningBindingId: own.id,
    })
    expect(decidedBy(t, item, [rule, own])).toMatchObject({
      id: own.id,
      scope: 'dataset',
      label: 'a · own schedule',
    })
    expect(decidedBy(t, item, [])).toMatchObject({
      scope: 'dataset',
      label: 'a · own schedule',
    })
  })

  it('lists the pauses that hold a flow', () => {
    expect(heldBy({ pausedBy: 'global' })).toEqual(['global'])
    expect(
      heldBy({
        pausedBy: 'binding:rule.probe.any.any',
        pausedBindingIds: ['rule.probe.any.any'],
      }),
    ).toEqual(['rule.probe.any.any'])
    expect(heldBy({})).toEqual([])
  })
})

describe('upcoming runs', () => {
  const flows = [{ name: 'a', target: 'dataset' }] as Flow[]
  const bindings = [
    {
      id: 'rule.b.any.any',
      scope: 'rule',
      flow: 'b',
      match: {},
      enabled: true,
      schedule: { everySeconds: 900 },
      nextRunAt: '2026-11-22T13:00:00Z',
    },
    {
      id: 'all.a',
      scope: 'all',
      flow: 'a',
      enabled: true,
      schedule: { everySeconds: 900 },
      nextRunAt: '2026-11-22T12:00:00Z',
    },
    {
      id: 'rule.c.any.any',
      scope: 'rule',
      flow: 'c',
      match: {},
      enabled: true,
      schedule: { everySeconds: 900 },
      nextRunAt: '2026-11-22T14:00:00Z',
      paused: { key: 'binding:rule.c.any.any' },
    },
    {
      id: 'rule.d.any.any',
      scope: 'rule',
      flow: 'd',
      match: {},
      enabled: true,
      schedule: null,
    },
  ] as unknown as Binding[]

  it('lists the soonest first, cuts the list and skips bindings that do not fire', () => {
    const found = upcomingRuns(t, bindings, flows, 2)
    expect(found.map((item) => item.flow)).toEqual(['a', 'b'])
    expect(found[0]!.applies).toBe('Every dataset')
    expect(found[1]!.applies).toBe('Every distribution')
    expect(upcomingRuns(t, bindings, flows, 5)).toHaveLength(3)
  })

  it('marks a paused binding', () => {
    expect(upcomingRuns(t, bindings, flows, 5)[2]!.paused).toBe(true)
  })
})

describe('how many distributions a flow reaches', () => {
  const catalog = [
    summary('a.one'),
    summary('b.two', { nature: 'realtime' }),
    summary('c.three', { lifecycle: 'retired' }),
    summary('d.four', { standard: { name: 'netex' } as never }),
  ]
  const bindings = [
    { id: 'r1', scope: 'rule', flow: 'probe', match: {}, enabled: true },
    {
      id: 'r2',
      scope: 'rule',
      flow: 'content',
      match: { standard: 'gtfs', nature: 'static' },
      enabled: true,
    },
    {
      id: 'o1',
      scope: 'distribution',
      flow: 'probe',
      distributionId: 'd.four',
      enabled: false,
    },
    {
      id: 'o2',
      scope: 'distribution',
      flow: 'content',
      distributionId: 'b.two',
      enabled: true,
    },
    {
      id: 'o3',
      scope: 'distribution',
      flow: 'content',
      distributionId: 'ghost',
      enabled: true,
      orphan: true,
    },
  ] as Binding[]

  it('lets the most specific binding decide and skips retired ones', () => {
    expect(distributionCount('probe', bindings, catalog)).toBe(2)
    expect(distributionCount('content', bindings, catalog)).toBe(2)
    expect(distributionCount('none', bindings, catalog)).toBe(0)
  })

  it('counts the distributions of a dataset a dataset binding covers, and lets it outrank a rule', () => {
    const own = (extra: Partial<Binding>) =>
      ({
        id: 'ds',
        scope: 'dataset',
        flow: 'content',
        datasetId: 'a',
        match: {},
        enabled: true,
        ...extra,
      }) as Binding
    const two = [
      summary('a.one'),
      summary('a.two', { nature: 'realtime' }),
      summary('b.three'),
    ]
    expect(distributionCount('content', [own({})], two)).toBe(2)
    expect(
      distributionCount('content', [own({ match: { nature: 'static' } })], two),
    ).toBe(1)
    const rule = {
      id: 'r',
      scope: 'rule',
      flow: 'content',
      match: {},
      enabled: true,
    } as Binding
    expect(distributionCount('content', [rule], two)).toBe(3)
    expect(
      distributionCount('content', [rule, own({ enabled: false })], two),
    ).toBe(1)
  })
})
