/** Changelog entries as the catalog sends them, for the tests of the changelog pages and panels. */
export const breakingRemoval = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
  kind: 'removal',
  severity: 'breaking',
  title: {
    en: 'The flat endpoint drops scode',
    de: 'Der flache Endpunkt verliert scode',
  },
  body: { en: '<p>Use <strong>code</strong>.</p><script>alert(1)</script>' },
  publishedAt: '2026-12-01T09:00:00Z',
  effectiveAt: '2099-03-01T00:00:00Z',
  subjects: [
    {
      type: 'data-service',
      id: 'opendatahub-timeseries-api',
      operation: 'GET /v2/flat/{stationType}',
      fields: { removed: ['scode'] },
      name: { en: 'Open Data Hub timeseries API' },
      url: 'https://docs.example/timeseries',
    },
    {
      type: 'collection',
      id: 'parking-stations',
      name: { en: 'Parking stations' },
    },
    { type: 'dataset', id: 'parking-stations.old' },
  ],
}

export const release = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a08',
  kind: 'release',
  severity: 'info',
  title: { en: 'New collection: weather stations' },
  publishedAt: '2026-11-12T09:00:00Z',
  subjects: [
    { type: 'collection', id: 'weather', name: { en: 'Weather stations' } },
  ],
}

export function changelogPage(
  items: object[],
  extra: { total?: number; pagenumber?: number; pagesize?: number } = {},
) {
  const pagesize = extra.pagesize ?? 20
  const total = extra.total ?? items.length
  return {
    items,
    total,
    totalPages: Math.ceil(total / pagesize),
    pagenumber: extra.pagenumber ?? 1,
    pagesize,
    facets: {
      kind: [
        { value: 'removal', count: 1 },
        { value: 'release', count: 1 },
      ],
      severity: [
        { value: 'breaking', count: 1 },
        { value: 'info', count: 1 },
      ],
    },
  }
}
