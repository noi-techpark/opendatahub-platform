import type {
  SnippetDataset,
  SnippetService,
} from '../src/core/snippets/index.ts'

export const open = [{ provider: { name: 'Open Provider' }, closed: false }]
export const closed = [
  { provider: { name: 'Open Provider' }, closed: false },
  { provider: { name: 'Closed Provider' }, closed: true },
]

export function dataset(
  standard: SnippetDataset['standard'],
  accessURL: string,
  options: Partial<SnippetDataset> = {},
): SnippetDataset {
  return {
    id: 'sample-collection.sample-dataset',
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
  dataset: SnippetDataset
  service?: SnippetService
}

export const cases: Case[] = [
  {
    name: 'content-optional',
    dataset: dataset(
      { name: 'opendatahub-content', entity: 'Accommodation' },
      'https://content.example.test/v1/Accommodation?tagfilter=hotel&pagesize=3',
    ),
    service: service(),
  },
  {
    name: 'content-closed',
    dataset: dataset(
      { name: 'opendatahub-content', entity: 'Poi' },
      'https://content.example.test/v1/Poi',
      { providers: closed },
    ),
    service: service({ maxPageSize: 50 }),
  },
  {
    name: 'content-odd-url',
    dataset: dataset(
      { name: 'opendatahub-content', entity: 'Poi' },
      "https://content.example.test/v1/Poi?rawfilter=in(TagIds.[],'lifts')&filter={a|b}&PageSize=7&language=en%20US#top",
    ),
    service: service(),
  },
  {
    name: 'content-no-token',
    dataset: dataset(
      { name: 'opendatahub-content' },
      'https://content.example.test/v1/Event',
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'timeseries-optional',
    dataset: dataset(
      { name: 'opendatahub-timeseries', entity: 'ParkingStation' },
      'https://series.example.test/v2/flat/ParkingStation?where=sactive.eq.true&limit=5',
    ),
    service: service({ maxPageSize: 200 }),
  },
  {
    name: 'timeseries-latest-closed',
    dataset: dataset(
      { name: 'opendatahub-timeseries', entity: 'ParkingStation' },
      'https://series.example.test/v2/flat/ParkingStation/*/latest',
      { providers: closed },
    ),
    service: service(),
  },
  {
    name: 'gtfs',
    dataset: dataset(
      { name: 'gtfs' },
      'https://files.example.test/feeds/static.zip',
      { mediaType: 'application/zip' },
    ),
  },
  {
    name: 'gtfs-rt-protobuf',
    dataset: dataset(
      { name: 'gtfs-rt' },
      'https://rt.example.test/trip-updates',
      { mediaType: 'application/x-protobuf' },
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'gtfs-rt-json',
    dataset: dataset(
      { name: 'gtfs-rt' },
      'https://rt.example.test/trip-updates',
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'siri',
    dataset: dataset(
      { name: 'siri', entity: 'VM' },
      'https://siri.example.test/vm?datasetId=op',
      { mediaType: 'application/xml' },
    ),
    service: service({ authentication: 'none' }),
  },
  {
    name: 'netex',
    dataset: dataset(
      { name: 'netex' },
      'https://files.example.test/netex/op.zip',
      { mediaType: 'application/zip' },
    ),
  },
  {
    name: 'gbfs',
    dataset: dataset(
      { name: 'gbfs', version: '2.3' },
      'https://share.example.test/gbfs/gbfs.json',
    ),
  },
]
