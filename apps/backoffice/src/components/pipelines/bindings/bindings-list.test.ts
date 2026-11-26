import { describe, expect, it } from 'vitest'
import { english as t } from '../../../../test/english.ts'
import type { Binding, Flow } from '../../../composables/engine-types.ts'
import {
  appliesTo,
  isFiltered,
  matchesFilter,
  serverFilter,
  sortBindings,
  type BindingsFilter,
} from './bindings-list.ts'

const flows = [
  { name: 'content', target: 'distribution' },
  { name: 'projection', target: 'dataset' },
  { name: 'timeseries-index', target: 'catalog' },
] as Flow[]

function binding(extra: Partial<Binding>): Binding {
  return {
    id: 'rule.content.opendatahub-content.static',
    scope: 'rule',
    flow: 'content',
    match: { standard: 'opendatahub-content', nature: 'static' },
    params: {},
    schedule: null,
    enabled: true,
    version: 1,
    ...extra,
  } as Binding
}

const empty: BindingsFilter = {
  flows: [],
  scope: '',
  paused: false,
  status: [],
  q: '',
}

describe('the filters set', () => {
  it('tells a filter from none', () => {
    expect(isFiltered(empty)).toBe(false)
    expect(isFiltered({ ...empty, q: 'x' })).toBe(true)
    expect(isFiltered({ ...empty, paused: true })).toBe(true)
    expect(isFiltered({ ...empty, flows: ['a'] })).toBe(true)
  })
})

describe('what the engine is asked', () => {
  it('sends a single flow or status, the scope and paused, never a list', () => {
    expect(serverFilter(empty)).toEqual({})
    expect(
      serverFilter({
        ...empty,
        flows: ['content'],
        status: ['failed'],
        scope: 'rule',
        paused: true,
      }),
    ).toEqual({
      flow: 'content',
      lastStatus: 'failed',
      scope: 'rule',
      paused: true,
    })
    expect(
      serverFilter({
        ...empty,
        flows: ['a', 'b'],
        status: ['failed', 'running'],
      }),
    ).toEqual({})
  })

  it('narrows several flows and statuses in the browser', () => {
    const failed = binding({
      lastRun: { id: 'r', status: 'failed' },
    } as Partial<Binding>)
    const both = { ...empty, flows: ['content', 'probe'] }
    expect(matchesFilter(t, failed, both, flows)).toBe(true)
    expect(matchesFilter(t, binding({ flow: 'gtfs' }), both, flows)).toBe(false)
    const statuses = { ...empty, status: ['failed', 'running'] as never }
    expect(matchesFilter(t, failed, statuses, flows)).toBe(true)
    expect(matchesFilter(t, binding({}), statuses, flows)).toBe(false)
  })

  it('searches the id, the flow and what it applies to', () => {
    const found = (q: string) =>
      matchesFilter(t, binding({}), { ...empty, q }, flows)
    expect(found('STATIC')).toBe(true)
    expect(found('content')).toBe(true)
    expect(found('open data hub content')).toBe(true)
    expect(found('gtfs')).toBe(false)
  })
})

describe('what a binding applies to', () => {
  it('says it in words by scope and by the target of the flow', () => {
    expect(appliesTo(t, binding({}), flows)).toBe(
      'Every distribution (Open Data Hub content, Static)',
    )
    expect(
      appliesTo(
        t,
        binding({ scope: 'distribution', distributionId: 'museums.pois' }),
        flows,
      ),
    ).toBe('museums.pois · own schedule')
    expect(
      appliesTo(
        t,
        binding({ scope: 'dataset', datasetId: 'museums', match: {} }),
        flows,
      ),
    ).toBe('museums · own schedule')
    expect(
      appliesTo(t, binding({ scope: 'all', flow: 'projection' }), flows),
    ).toBe('Every dataset')
    expect(
      appliesTo(t, binding({ scope: 'all', flow: 'timeseries-index' }), flows),
    ).toBe('The catalog')
  })

  it('sorts by flow, then from the least specific rule to the override', () => {
    const list = [
      binding({ id: 'd', scope: 'distribution', distributionId: 'a.b' }),
      binding({ id: 'ds', scope: 'dataset', datasetId: 'a', match: {} }),
      binding({ id: 's', match: { standard: 'gtfs', nature: 'static' } }),
      binding({ id: 'a', match: {} }),
      binding({ id: 'p', flow: 'probe', match: {} }),
    ]
    expect(sortBindings(list).map((item) => item.id)).toEqual([
      'a',
      's',
      'ds',
      'd',
      'p',
    ])
  })
})
