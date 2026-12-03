import type {
  SnippetDistribution,
  SnippetService,
} from '../src/core/snippets/index.ts'

export const open = [{ provider: { name: 'Open Provider' }, closed: false }]
export const closed = [
  { provider: { name: 'Open Provider' }, closed: false },
  { provider: { name: 'Closed Provider' }, closed: true },
]

export function distribution(
  standard: SnippetDistribution['standard'],
  accessURL: string,
  options: Partial<SnippetDistribution> = {},
): SnippetDistribution {
  return {
    id: 'sample-dataset.sample-distribution',
    standard,
    mediaType: 'application/json',
    accessURL,
    providers: open,
    ...options,
  }
}

export function service(options: Partial<SnippetService> = {}): SnippetService {
  return { title: { en: 'Sample API' }, authentication: 'optional', ...options }
}

export interface Case {
  name: string
  distribution: SnippetDistribution
  service?: SnippetService
}

export const cases: Case[] = [
  {
    name: 'content-optional',
    distribution: distribution(
      { name: 'opendatahub-content', entity: 'Accommodation' },
      'https://content.example.test/v1/Accommodation?tagfilter=hotel&pagesize=3',
    ),
    service: service(),
  },
  {
    name: 'content-closed',
    distribution: distribution(
      { name: 'opendatahub-content', entity: 'Poi' },
      'https://content.example.test/v1/Poi',
      { providers: closed },
    ),
    service: service({ maxPageSize: 50 }),
  },
  {
    name: 'content-odd-url',
    distribution: distribution(
      { name: 'opendatahub-content', entity: 'Poi' },
      "https://content.example.test/v1/Poi?rawfilter=in(TagIds.[],'lifts')&filter={a|b}&PageSize=7&language=en%20US#top",
    ),
    service: service(),
  },
  {
    name: 'content-no-token',
    distribution: distribution(
      { name: 'opendatahub-content' },
      'https://content.example.test/v1/Event',
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'timeseries-optional',
    distribution: distribution(
      { name: 'opendatahub-timeseries', entity: 'ParkingStation' },
      'https://series.example.test/v2/flat/ParkingStation?where=sactive.eq.true&limit=5',
    ),
    service: service({ maxPageSize: 200 }),
  },
  {
    name: 'timeseries-latest-closed',
    distribution: distribution(
      { name: 'opendatahub-timeseries', entity: 'ParkingStation' },
      'https://series.example.test/v2/flat/ParkingStation/*/latest',
      { providers: closed },
    ),
    service: service(),
  },
  {
    name: 'gtfs',
    distribution: distribution(
      { name: 'gtfs' },
      'https://files.example.test/feeds/static.zip',
      { mediaType: 'application/zip' },
    ),
  },
  {
    name: 'gtfs-rt-protobuf',
    distribution: distribution(
      { name: 'gtfs-rt' },
      'https://rt.example.test/trip-updates',
      { mediaType: 'application/x-protobuf' },
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'gtfs-rt-json',
    distribution: distribution(
      { name: 'gtfs-rt' },
      'https://rt.example.test/trip-updates',
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'siri',
    distribution: distribution(
      { name: 'siri', entity: 'VM' },
      'https://siri.example.test/vm?datasetId=op',
      { mediaType: 'application/xml' },
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'netex',
    distribution: distribution(
      { name: 'netex' },
      'https://files.example.test/netex/op.zip',
      { mediaType: 'application/zip' },
    ),
  },
  {
    name: 'gbfs',
    distribution: distribution(
      { name: 'gbfs', version: '2.3' },
      'https://share.example.test/gbfs/gbfs.json',
    ),
  },
]
