import { describe, expect, it } from 'vitest'
import { english as t } from '../../../../test/english.ts'
import type { DatasetSummary } from '../../../api/types.ts'
import type {
  Binding,
  EffectiveFlow,
  Flow,
  Pause,
} from '../../../composables/engine-types.ts'
import {
  decidedBy,
  datasetCount,
  emptyFilter,
  heldBy,
  matchesRow,
  nextRunOf,
  sortRows,
  upcomingRuns,
  type DatasetRow,
} from './datasets.ts'

function summary(id: string, extra: Partial<DatasetSummary> = {}) {
  return {
    id,
    collectionId: id.split('.')[0],
    title: { en: `Title of ${id}` },
    standard: { name: 'gtfs' },
    nature: 'static',
    lifecycle: 'supported',
    ...extra,
  } as DatasetSummary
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
  extra: Partial<DatasetRow> = {},
): DatasetRow {
  return {
    summary: summary(id),
    state: flows ? 'ready' : 'pending',
    ...(flows
      ? {
          resolved: {
            datasetId: id,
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

  it('searches the id, the collection and the title', () => {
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

  it('finds paused datasets by a held flow or by the global pause', () => {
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
      bindingIds: ['rule.probe.any.any', 'dataset.probe.a.one'],
      winningBindingId: 'dataset.probe.a.one',
    })
    expect(decidedBy(t, item, [rule])).toMatchObject({
      id: 'dataset.probe.a.one',
      scope: 'dataset',
      label: 'a.one · own schedule',
    })
    expect(
      decidedBy(t, effective('probe', { bindingIds: [rule.id] }), [rule]),
    ).toMatchObject({ scope: 'rule', label: 'Every dataset (GTFS)' })
  })

  it('reads a collection binding that wins, from the list or from its id', () => {
    const own = {
      id: 'collection.probe.a.any.any',
      scope: 'collection',
      collectionId: 'a',
      match: {},
    } as Binding
    const item = effective('probe', {
      bindingIds: ['rule.probe.any.any', own.id],
      winningBindingId: own.id,
    })
    expect(decidedBy(t, item, [rule, own])).toMatchObject({
      id: own.id,
      scope: 'collection',
      label: 'a · own schedule',
    })
    expect(decidedBy(t, item, [])).toMatchObject({
      scope: 'collection',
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
  const flows = [{ name: 'a', target: 'collection' }] as Flow[]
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
    expect(found[0]!.applies).toBe('Every collection')
    expect(found[1]!.applies).toBe('Every dataset')
    expect(upcomingRuns(t, bindings, flows, 5)).toHaveLength(3)
  })

  it('marks a paused binding', () => {
    expect(upcomingRuns(t, bindings, flows, 5)[2]!.paused).toBe(true)
  })
})

describe('how many datasets a flow reaches', () => {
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
      scope: 'dataset',
      flow: 'probe',
      datasetId: 'd.four',
      enabled: false,
    },
    {
      id: 'o2',
      scope: 'dataset',
      flow: 'content',
      datasetId: 'b.two',
      enabled: true,
    },
    {
      id: 'o3',
      scope: 'dataset',
      flow: 'content',
      datasetId: 'ghost',
      enabled: true,
      orphan: true,
    },
  ] as Binding[]

  it('lets the most specific binding decide and skips retired ones', () => {
    expect(datasetCount('probe', bindings, catalog)).toBe(2)
    expect(datasetCount('content', bindings, catalog)).toBe(2)
    expect(datasetCount('none', bindings, catalog)).toBe(0)
  })

  it('counts the datasets of a collection a collection binding covers, and lets it outrank a rule', () => {
    const own = (extra: Partial<Binding>) =>
      ({
        id: 'c',
        scope: 'collection',
        flow: 'content',
        collectionId: 'a',
        match: {},
        enabled: true,
        ...extra,
      }) as Binding
    const two = [
      summary('a.one'),
      summary('a.two', { nature: 'realtime' }),
      summary('b.three'),
    ]
    expect(datasetCount('content', [own({})], two)).toBe(2)
    expect(
      datasetCount('content', [own({ match: { nature: 'static' } })], two),
    ).toBe(1)
    const rule = {
      id: 'r',
      scope: 'rule',
      flow: 'content',
      match: {},
      enabled: true,
    } as Binding
    expect(datasetCount('content', [rule], two)).toBe(3)
    expect(datasetCount('content', [rule, own({ enabled: false })], two)).toBe(
      1,
    )
  })
})
