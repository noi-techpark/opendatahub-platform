import { describe, expect, it } from 'vitest'
import {
  distinctProviders,
  datasetCounts,
  emptyDatasetFilters,
  filterDatasets,
  noLicense,
  orderDatasets,
  pageWindow,
  providersOf,
  type DatasetFilters,
} from './dataset-filters.ts'
import type { DatasetProvider, DatasetSummary } from './types.ts'

const bolzano: DatasetProvider = {
  provider: { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
  technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
  license: 'CC0-1.0',
  closed: false,
}
const sasa: DatasetProvider = {
  provider: { name: 'SASA' },
  license: 'CC-BY-4.0',
  closed: false,
}
const private1: DatasetProvider = {
  provider: { name: 'Private operator' },
  closed: true,
}
const unnamed: DatasetProvider = { license: 'CC0-1.0', closed: false }

function make(id: string, extra: Partial<DatasetSummary> = {}): DatasetSummary {
  return {
    id: `bus.${id}`,
    collectionId: 'bus',
    title: { en: `Title ${id}` },
    standard: { name: 'gtfs' },
    mediaType: 'application/zip',
    nature: 'static',
    lifecycle: 'supported',
    closed: false,
    accessURL: 'https://api.example/',
    health: 'reachable',
    providers: [bolzano],
    ...extra,
  }
}

const all = [
  make('alpha', { modified: '2026-01-02T00:00:00Z' }),
  make('bravo', {
    standard: { name: 'siri' },
    mediaType: 'application/xml',
    nature: 'realtime',
    health: 'unreachable',
    providers: [sasa, bolzano],
    modified: '2026-03-01T00:00:00Z',
  }),
  make('charlie', {
    standard: { name: 'gtfs-rt' },
    nature: 'realtime',
    lifecycle: 'beta',
    providers: [private1],
  }),
  make('delta', { providers: [] }),
]

const filters = (patch: Partial<DatasetFilters>): DatasetFilters => ({
  ...emptyDatasetFilters,
  ...patch,
})
const ids = (rows: DatasetSummary[]) =>
  rows.map((row) => row.id.replace('bus.', ''))

describe('filterDatasets', () => {
  it('keeps everything when no filter is set', () => {
    expect(ids(filterDatasets(all, emptyDatasetFilters, 'en'))).toEqual([
      'alpha',
      'bravo',
      'charlie',
      'delta',
    ])
  })

  it('matches any selected value of a facet and all facets together', () => {
    const rows = filterDatasets(
      all,
      filters({ nature: ['realtime'], standard: ['siri', 'gtfs'] }),
      'en',
    )
    expect(ids(rows)).toEqual(['bravo'])
  })

  it('finds a provider by key and by technical provider name, and a license by value and as none', () => {
    expect(
      ids(filterDatasets(all, filters({ provider: ['SASA'] }), 'en')),
    ).toEqual(['bravo'])
    expect(
      ids(
        filterDatasets(
          all,
          filters({ provider: ['municipality-of-bolzano'] }),
          'en',
        ),
      ),
    ).toEqual(['alpha', 'bravo'])
    expect(ids(filterDatasets(all, filters({ q: 'noi tech' }), 'en'))).toEqual([
      'alpha',
      'bravo',
    ])
    expect(
      ids(filterDatasets(all, filters({ license: [noLicense] }), 'en')),
    ).toEqual(['charlie'])
  })

  it('keeps the open or the closed datasets by their closed flag', () => {
    const rows = [make('a'), make('b', { closed: true }), make('c')]
    expect(
      ids(filterDatasets(rows, filters({ access: 'closed' }), 'en')),
    ).toEqual(['b'])
    expect(
      ids(filterDatasets(rows, filters({ access: 'open' }), 'en')),
    ).toEqual(['a', 'c'])
    expect(
      ids(filterDatasets(rows, filters({ access: undefined }), 'en')),
    ).toEqual(['a', 'b', 'c'])
  })

  it('leaves a dataset that is no longer served out of both access choices', () => {
    const rows = [
      make('a'),
      make('b', { closed: true, lifecycle: 'retired' }),
      make('c', { lifecycle: 'retired' }),
    ]
    for (const access of ['open', 'closed'] as const) {
      expect(ids(filterDatasets(rows, filters({ access }), 'en'))).toEqual(
        access === 'open' ? ['a'] : [],
      )
    }
    expect(ids(filterDatasets(rows, filters({}), 'en'))).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('searches the title in the language, the id and the media type filter', () => {
    const rows = [
      make('one', { title: { en: 'Bus', it: 'Autobus' } }),
      make('two'),
    ]
    expect(ids(filterDatasets(rows, filters({ q: 'autobus' }), 'it'))).toEqual([
      'one',
    ])
    expect(ids(filterDatasets(rows, filters({ q: 'bus.two' }), 'en'))).toEqual([
      'two',
    ])
    expect(
      ids(filterDatasets(all, filters({ media: 'application/xml' }), 'en')),
    ).toEqual(['bravo'])
  })

  it('matches a provider and a license together on one provider entry', () => {
    const rows = filterDatasets(
      all,
      filters({ provider: ['SASA'], license: ['CC0-1.0'] }),
      'en',
    )
    expect(ids(rows)).toEqual([])
    expect(
      ids(
        filterDatasets(
          all,
          filters({ provider: ['SASA'], license: ['CC-BY-4.0'] }),
          'en',
        ),
      ),
    ).toEqual(['bravo'])
    expect(
      ids(
        filterDatasets(
          all,
          filters({ provider: ['SASA', 'Private operator'] }),
          'en',
        ),
      ),
    ).toEqual(['bravo', 'charlie'])
  })

  it('compares free-text provider names trimmed', () => {
    const padded = [
      make('p', { providers: [{ ...sasa, provider: { name: 'SASA ' } }] }),
    ]
    expect(
      ids(filterDatasets(padded, filters({ provider: ['SASA'] }), 'en')),
    ).toEqual(['p'])
    expect(distinctProviders(padded, 'en').map((entry) => entry.name)).toEqual([
      'SASA',
    ])
  })

  it('treats a dataset without a providers field as having none', () => {
    const legacy = { ...make('old') } as Partial<DatasetSummary>
    delete legacy.providers
    expect(providersOf(legacy)).toEqual([])
    expect(
      filterDatasets(
        [legacy as DatasetSummary],
        filters({ provider: ['SASA'] }),
        'en',
      ),
    ).toEqual([])
  })
})

describe('datasetCounts', () => {
  it('counts a value with every other filter applied and its own facet open', () => {
    const counts = datasetCounts(all, filters({ nature: ['realtime'] }), 'en')
    expect(counts.nature.get('static')).toBe(2)
    expect(counts.nature.get('realtime')).toBe(2)
    expect(counts.standard.get('siri')).toBe(1)
    expect(counts.standard.get('gtfs')).toBeUndefined()
  })

  it('has no entry for a value no remaining dataset has, so it can be disabled', () => {
    const counts = datasetCounts(all, filters({ provider: ['SASA'] }), 'en')
    expect(counts.standard.get('gtfs-rt') ?? 0).toBe(0)
    expect(counts.provider.get('Private operator')).toBe(1)
  })

  it('counts a provider through the entries of the chosen licenses, and a license through the chosen providers', () => {
    const counts = datasetCounts(all, filters({ license: ['CC0-1.0'] }), 'en')
    expect(counts.provider.get('municipality-of-bolzano')).toBe(2)
    expect(counts.provider.get('SASA')).toBeUndefined()
    const byProvider = datasetCounts(all, filters({ provider: ['SASA'] }), 'en')
    expect(byProvider.license.get('CC-BY-4.0')).toBe(1)
    expect(byProvider.license.get('CC0-1.0')).toBeUndefined()
  })

  it('counts a dataset once for a license two providers share', () => {
    const rows = [
      make('x', {
        providers: [bolzano, { ...bolzano, provider: { name: 'B' } }],
      }),
    ]
    expect(
      datasetCounts(rows, emptyDatasetFilters, 'en').license.get('CC0-1.0'),
    ).toBe(1)
  })

  it('counts the license of an entry that names no provider, and no provider for it', () => {
    const counts = datasetCounts(
      [make('echo', { providers: [unnamed] })],
      emptyDatasetFilters,
      'en',
    )
    expect(counts.license.get('CC0-1.0')).toBe(1)
    expect(counts.provider.size).toBe(0)
  })

  it('counts the license of a provider without one as none', () => {
    expect(
      datasetCounts(all, emptyDatasetFilters, 'en').license.get(noLicense),
    ).toBe(1)
  })
})

describe('distinctProviders', () => {
  it('lists each named provider once by key, with its technical providers and whether any entry is closed', () => {
    const list = distinctProviders(
      [...all, make('echo', { providers: [unnamed] })],
      'en',
    )
    expect(list.map((entry) => [entry.key, entry.name])).toEqual([
      ['municipality-of-bolzano', 'Municipality of Bolzano'],
      ['Private operator', 'Private operator'],
      ['SASA', 'SASA'],
    ])
    expect(list[0]).toMatchObject({ technicalProviders: ['NOI Techpark'] })
    expect(list[1]).toMatchObject({ closed: true })
  })
})

describe('orderDatasets', () => {
  it('sorts by title and by first provider', () => {
    expect(ids(orderDatasets(all, 'title', 'en'))).toEqual([
      'alpha',
      'bravo',
      'charlie',
      'delta',
    ])
    expect(ids(orderDatasets(all, 'provider', 'en'))).toEqual([
      'delta',
      'alpha',
      'charlie',
      'bravo',
    ])
  })
})

describe('pageWindow', () => {
  it('slices a page and holds a requested page within the pages there are', () => {
    expect(pageWindow(43, 2, 10)).toMatchObject({
      page: 2,
      pageCount: 5,
      from: 11,
      to: 20,
      start: 10,
      end: 20,
    })
    expect(pageWindow(43, 9, 10)).toMatchObject({ page: 5, from: 41, to: 43 })
  })

  it('has one empty page for no rows', () => {
    expect(pageWindow(0, 3, 10)).toMatchObject({
      page: 1,
      pageCount: 1,
      from: 0,
      to: 0,
    })
  })
})
