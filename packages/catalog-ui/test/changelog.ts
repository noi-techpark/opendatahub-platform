import type { ChangelogEntry } from '../src/core/types.ts'

/** A published entry with what a test does not set filled in. */
export function changelogEntry(
  overrides: Partial<ChangelogEntry> = {},
): ChangelogEntry {
  return {
    id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    kind: 'deprecation',
    severity: 'breaking',
    title: {
      en: 'The flat station endpoint drops scode',
      de: 'Der Endpunkt verliert scode',
    },
    publishedAt: '2026-12-01T09:00:00Z',
    effectiveAt: '2027-03-01T00:00:00Z',
    subjects: [
      {
        type: 'data-service',
        id: 'opendatahub-timeseries-api',
        operation: 'GET /v2/flat/{stationType}',
        fields: { deprecated: ['scode'] },
        name: { en: 'Open Data Hub timeseries API' },
        url: 'https://docs.example/timeseries',
      },
      {
        type: 'collection',
        id: 'parking-stations',
        name: { en: 'Parking stations', de: 'Parkplätze' },
      },
    ],
    ...overrides,
  }
}
