// Demonstration catalog for development and tests: the datasets of PLAN §9 with one
// distribution per endpoint and its providers (ADR 0021), built on the contract examples.
// Never bundled into production.
import type {
  Area,
  Category,
  DataService,
  Dataset,
  Detail,
  Distribution,
  DistributionSchema,
  EnhancementSlice,
  Fact,
  Lifecycle,
  Nature,
  Part,
  DistributionProvider,
  PublicProbe,
  Provider,
  ProviderRef,
  StandardName,
  Timeseries,
  TimeseriesObservation,
  Tool,
} from '../../src/api/types.ts'
import { catalogExamples } from './contract-examples.ts'

const southTyrol = [10.38, 46.21, 12.48, 47.1]
const bolzano = [11.3, 46.47, 11.38, 46.52]
const merano = [11.13, 46.65, 11.18, 46.69]
const a22 = [10.98, 45.45, 11.6, 47.0]
const trentino = [10.5, 45.7, 11.9, 46.5]

export function boxArea(bbox: number[]): Area {
  const [west, south, east, north] = bbox as [number, number, number, number]
  return {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  }
}

interface DistributionSeed {
  id: string
  title: Detail
  providers: DistributionProvider[]
  standard: StandardName
  version?: string
  entity?: string
  mediaType: string
  nature: Nature
  lifecycle?: Lifecycle
  accessURL: string
  accessService?: string
  bbox?: number[]
  temporal?: { start?: string; end?: string }
  recordCount?: number
  facts?: Fact[]
  preview?: boolean
  health?: Distribution['health']
  timeseries?: TimeseriesObservation[]
}

const timeseriesApi = 'https://mobility.api.opendatahub.com/v2/flat'

function text(
  en: string,
  it?: string,
  de?: string,
  description?: string,
): Detail {
  const detail: Detail = { en: { title: en } }
  if (description) detail.en.description = description
  if (it) detail.it = { title: it }
  if (de) detail.de = { title: de }
  return detail
}

/** A registered provider as the mock stores it; the counts are read from the distributions. */
export type RegisteredProvider = Omit<
  Provider,
  'distributionCount' | 'datasetCount'
>

function registered(id: string, name: string, website?: string) {
  return { id, name, ...(website ? { website } : {}) }
}

const example = catalogExamples.getProvider
const bolzanoExample: RegisteredProvider = {
  id: example.id,
  name: example.name,
  description: example.description,
  profile: example.profile,
  website: example.website,
  email: example.email,
}

export const providerFixtures: RegisteredProvider[] = [
  bolzanoExample,
  registered('noi-techpark', 'NOI Techpark', 'https://noi.bz.it'),
  registered('sta', 'STA – Südtiroler Transportstrukturen AG'),
  registered('idm-suedtirol', 'IDM Südtirol'),
  registered('a22', 'Autostrada del Brennero', 'https://www.autobrennero.it'),
  registered('municipality-of-merano', 'Municipality of Merano'),
  registered('alperia', 'Alperia'),
  registered('route220', 'Route220'),
  registered('appa-bolzano', 'APPA Bolzano'),
  registered('appa-trento', 'APPA Trento'),
  registered(
    'autonomous-province-of-bolzano',
    'Autonomous Province of Bolzano',
  ),
  registered('autonomous-province-of-trento', 'Autonomous Province of Trento'),
  registered('skyalps', 'SkyAlps'),
]

/** A registered organisation by its id, any other by its name as free text. */
function ref(name: string): ProviderRef {
  const found = providerFixtures.find((entry) => entry.name === name)
  return found ? { id: found.id, name } : { name }
}

function provider(
  name: string,
  license: string | null = 'CC0-1.0',
  extra: Partial<DistributionProvider> = {},
): DistributionProvider {
  return {
    provider: ref(name),
    ...(license ? { license } : {}),
    closed: false,
    ...extra,
  }
}

const noi = { technicalProvider: ref('NOI Techpark') }
const staName = 'STA – Südtiroler Transportstrukturen AG'
const sta = provider(staName, 'CC0-1.0', noi)
const idm = provider('IDM Südtirol', 'CC0-1.0', noi)

function series(
  name: string,
  period: number,
  description?: string,
  unit = '',
  type = 'Instantaneous',
): TimeseriesObservation {
  return {
    name,
    unit,
    type,
    period,
    ...(description ? { description } : {}),
  }
}

const parkingSeries = (period: number) => [
  series('free', period, 'Free parking spaces'),
  series('occupied', period, 'Occupied parking spaces'),
]

const chargingSeries = [
  series('number-available', 300, 'Number of available charging points'),
  series('echarging-plug-status', 300, 'Status of a charging plug'),
]

const airSeries = [
  series('NO2 - Ossidi di azoto', 3600, 'Nitrogen dioxide', 'µg/m³', 'Mean'),
  series('O3', 3600, 'Ozone', 'µg/m³', 'Mean'),
  series('PM10', 3600, 'Particulate matter up to 10 µm', 'µg/m³', 'Mean'),
]

const probeOk: PublicProbe = {
  at: '2026-11-20T08:15:02Z',
  statusCode: 200,
  latencyMs: 184,
}

function makeDistribution(seed: DistributionSeed): Distribution {
  const health = seed.health ?? 'reachable'
  const datasetId = seed.id.split('.')[0]!
  const enhancement: Distribution['enhancement'] = {
    facts: seed.facts ?? [],
    modified: '2026-11-19T22:00:00Z',
  }
  if (seed.bbox) enhancement.bbox = seed.bbox
  if (seed.temporal) enhancement.temporal = seed.temporal
  if (seed.recordCount !== undefined) enhancement.recordCount = seed.recordCount
  if (seed.timeseries) enhancement.timeseries = seed.timeseries
  if (seed.preview && seed.nature !== 'realtime') {
    enhancement.preview = {
      tiles: `http://localhost:8000/tiles/layer/${seed.id}/{z}/{x}/{y}.pbf`,
      layers: ['features'],
      minzoom: 6,
      maxzoom: 16,
    }
  }
  const distribution: Distribution = {
    id: seed.id,
    datasetId,
    detail: seed.title,
    hasLanguage: Object.keys(seed.title) as Distribution['hasLanguage'],
    providers: seed.providers,
    standard: {
      name: seed.standard,
      ...(seed.version ? { version: seed.version } : {}),
      ...(seed.entity ? { entity: seed.entity } : {}),
    },
    mediaType: seed.mediaType,
    nature: seed.nature,
    lifecycle: seed.lifecycle ?? 'supported',
    accessURL: seed.accessURL,
    enhancement,
    health,
  }
  if (seed.accessService) distribution.accessService = seed.accessService
  if (health === 'reachable') distribution.latestProbe = probeOk
  if (health === 'unreachable') {
    distribution.unreachableSince = '2026-11-19T14:05:00Z'
    distribution.latestProbe = {
      at: '2026-11-20T08:15:02Z',
      latencyMs: 10000,
      error: 'dial tcp: i/o timeout',
    }
  }
  return distribution
}

function timeseries(
  id: string,
  title: string,
  providers: DistributionProvider[],
  entity: string,
  bbox: number[],
  stations: number,
  extra: Partial<DistributionSeed> = {},
): DistributionSeed {
  const latest = id.endsWith('.latest')
  return {
    id,
    title: text(title),
    providers,
    standard: 'opendatahub-timeseries',
    version: 'v2',
    entity,
    mediaType: 'application/json',
    nature: latest ? 'realtime' : 'static',
    accessURL: `${timeseriesApi}/${entity}${latest ? '/*/latest' : ''}`,
    accessService: 'opendatahub-timeseries-api',
    bbox,
    temporal: { start: '2014-03-01T00:00:00Z' },
    recordCount: stations,
    preview: !latest,
    facts: [
      {
        key: 'stations',
        label: { en: 'Stations', it: 'Stazioni', de: 'Stationen' },
        value: stations,
      },
    ],
    ...extra,
  }
}

const parkingProviders = [
  provider('Autostrada del Brennero', 'CC0-1.0', noi),
  provider('Municipality of Bolzano', 'CC0-1.0', noi),
  provider('Municipality of Merano', 'CC0-1.0', noi),
]
const sensorProviders = [
  provider('Municipality of Merano', 'CC0-1.0', noi),
  provider('Bitapp', 'CC-BY-4.0', noi),
]
const chargingProviders = [
  provider('Alperia', 'CC0-1.0', noi),
  provider('Neogy', 'CC0-1.0', noi),
  provider('Route220', 'CC0-1.0', noi),
]
const airProviders = [
  provider('APPA Bolzano', 'CC-BY-4.0', noi),
  provider('APPA Trento', 'CC-BY-4.0', noi),
  provider('Autostrada del Brennero', 'CC0-1.0', noi),
]

const distributionSeeds: DistributionSeed[] = [
  {
    id: 'sta-public-transport.gtfs-static',
    title: text(
      'South Tyrol timetables (GTFS)',
      'Orari Alto Adige (GTFS)',
      'Fahrpläne Südtirol (GTFS)',
      'Scheduled public transport of South Tyrol as one GTFS zip, renewed with every timetable change.',
    ),
    providers: [sta],
    standard: 'gtfs',
    mediaType: 'application/zip',
    nature: 'static',
    accessURL:
      'https://gtfs.api.opendatahub.com/v1/dataset/sta-time-tables/raw',
    bbox: southTyrol,
    temporal: { start: '2025-12-14T00:00:00Z', end: '2026-12-12T23:59:59Z' },
    recordCount: 1840211,
    preview: true,
    facts: [
      { key: 'agencies', label: { en: 'Agencies' }, value: 9 },
      { key: 'routes', label: { en: 'Routes' }, value: 412 },
      {
        key: 'stops',
        label: { en: 'Stops', it: 'Fermate', de: 'Haltestellen' },
        value: 7212,
      },
      { key: 'trips', label: { en: 'Trips' }, value: 98144 },
      {
        key: 'validity',
        label: { en: 'Service validity' },
        value: { from: '2025-12-14', to: '2026-12-12' },
      },
    ],
  },
  {
    id: 'sta-public-transport.gtfs-rt-protobuf',
    title: text('South Tyrol trip updates (GTFS-RT, protobuf)'),
    providers: [provider(staName)],
    standard: 'gtfs-rt',
    entity: 'TripUpdate',
    mediaType: 'application/x-protobuf',
    nature: 'realtime',
    accessURL:
      'https://gtfs.api.opendatahub.com/v1/sta-time-tables/rt/trip-updates',
    bbox: southTyrol,
    facts: [
      {
        key: 'entityTypes',
        label: { en: 'Entity types' },
        value: ['TripUpdate'],
      },
      { key: 'entities', label: { en: 'Entities per sample' }, value: 1312 },
    ],
  },
  {
    id: 'sta-public-transport.gtfs-rt-json',
    title: text('South Tyrol trip updates (GTFS-RT, JSON)'),
    providers: [provider(staName)],
    standard: 'gtfs-rt',
    entity: 'TripUpdate',
    mediaType: 'application/json',
    nature: 'realtime',
    lifecycle: 'beta',
    accessURL:
      'https://gtfs.api.opendatahub.com/v1/sta-time-tables/rt/trip-updates.json',
    bbox: southTyrol,
  },
  {
    id: 'sta-public-transport.gtfs-rt-vehicle-positions-json',
    title: text('South Tyrol vehicle positions (GTFS-RT, JSON)'),
    providers: [provider(staName)],
    standard: 'gtfs-rt',
    version: '2.0',
    entity: 'VehiclePosition',
    mediaType: 'application/json',
    nature: 'realtime',
    accessURL:
      'https://gtfs.api.opendatahub.com/v1/realtime/sta-time-tables/vehicle-positions',
    bbox: southTyrol,
  },
  {
    id: 'sta-public-transport.siri-vm',
    title: text('South Tyrol vehicle monitoring (SIRI VM)'),
    providers: [
      provider(staName, null, {
        technicalProvider: { name: 'Entur (Anshar)' },
      }),
    ],
    standard: 'siri',
    version: '2.0',
    entity: 'VM',
    mediaType: 'application/xml',
    nature: 'realtime',
    accessURL:
      'https://siri.api.opendatahub.com/v1/rest/vm?datasetId=SAD-trains',
    bbox: southTyrol,
  },
  {
    id: 'sta-public-transport.netex',
    title: text('South Tyrol timetables (NeTEx, Italian profile)'),
    providers: [sta],
    standard: 'netex',
    version: 'it-1.0',
    mediaType: 'application/zip',
    nature: 'static',
    accessURL: 'http://localhost:8000/opendatahub-served/netex/sta/latest.zip',
    bbox: southTyrol,
    temporal: { start: '2025-12-14T00:00:00Z', end: '2026-12-12T23:59:59Z' },
    preview: true,
    facts: [
      { key: 'lines', label: { en: 'Lines' }, value: 398 },
      { key: 'stopPlaces', label: { en: 'Stop places' }, value: 3920 },
      {
        key: 'frames',
        label: { en: 'Frames present' },
        value: ['ResourceFrame', 'ServiceFrame', 'TimetableFrame'],
      },
    ],
  },
  {
    id: 'sta-public-transport.siri-et',
    title: text('South Tyrol estimated timetables (SIRI ET)'),
    providers: [
      provider(staName, null, {
        technicalProvider: { name: 'Entur (Anshar)' },
      }),
    ],
    standard: 'siri',
    version: '2.0',
    entity: 'EstimatedTimetable',
    mediaType: 'application/xml',
    nature: 'realtime',
    accessURL:
      'https://siri.api.opendatahub.com/v1/rest/et?datasetId=SAD-trains',
    health: 'unreachable',
  },
  timeseries(
    'parking-stations.latest',
    'Parking stations, latest occupancy',
    parkingProviders,
    'ParkingStation',
    a22,
    61,
    { timeseries: parkingSeries(300) },
  ),
  timeseries(
    'parking-stations.inventory',
    'Parking stations, inventory',
    parkingProviders,
    'ParkingStation',
    a22,
    61,
    { timeseries: parkingSeries(300) },
  ),
  timeseries(
    'parking-stations.facilities-inventory',
    'Parking facilities, inventory',
    [provider('Municipality of Bolzano', 'CC0-1.0', noi)],
    'ParkingFacility',
    bolzano,
    7,
    { lifecycle: 'deprecated' },
  ),
  timeseries(
    'parking-sensors.inventory',
    'Parking sensors, inventory',
    sensorProviders,
    'ParkingSensor',
    merano,
    412,
    { timeseries: parkingSeries(60) },
  ),
  timeseries(
    'parking-sensors.latest',
    'Parking sensors, latest occupancy',
    sensorProviders,
    'ParkingSensor',
    merano,
    412,
    { timeseries: parkingSeries(60) },
  ),
  timeseries(
    'e-charging-stations.inventory',
    'E-charging stations, inventory',
    chargingProviders,
    'EChargingStation',
    southTyrol,
    698,
    { timeseries: chargingSeries },
  ),
  timeseries(
    'e-charging-stations.latest',
    'E-charging stations, latest availability',
    chargingProviders,
    'EChargingStation',
    southTyrol,
    698,
    { timeseries: chargingSeries },
  ),
  {
    id: 'e-charging-stations.route220.archive',
    title: text('E-charging network Route220, archive'),
    providers: [provider('Route220')],
    standard: 'opendatahub-timeseries',
    version: 'v2',
    entity: 'EChargingStation',
    mediaType: 'application/json',
    nature: 'archive',
    accessURL:
      'http://localhost:8000/opendatahub-served/archive/e-charging-stations/',
    temporal: { start: '2019-01-01T00:00:00Z', end: '2021-12-31T23:59:59Z' },
    facts: [{ key: 'parts', label: { en: 'Monthly files' }, value: 36 }],
    health: 'unknown',
  },
  timeseries(
    'air-quality.inventory',
    'Air quality stations, inventory',
    airProviders,
    'EnvironmentStation',
    trentino,
    44,
    { timeseries: airSeries },
  ),
  timeseries(
    'air-quality.latest',
    'Air quality stations, latest measurements',
    airProviders,
    'EnvironmentStation',
    trentino,
    44,
    { timeseries: airSeries, lifecycle: 'beta' },
  ),
  {
    id: 'activities-and-pois.pois',
    title: text(
      'Activities and points of interest',
      'Attività e punti di interesse',
      'Aktivitäten und Sehenswürdigkeiten',
    ),
    providers: [
      idm,
      provider('Autonomous Province of Bolzano', 'proprietary', {
        closed: true,
        accessRequest: 'https://geoservices.provincia.bz.it/access-request',
      }),
      provider('Autonomous Province of Trento', null, { closed: true }),
    ],
    standard: 'opendatahub-content',
    version: 'v1',
    entity: 'ODHActivityPoi',
    mediaType: 'application/json',
    nature: 'static',
    accessURL: 'https://tourism.api.opendatahub.com/v1/ODHActivityPoi',
    accessService: 'opendatahub-content-api',
    bbox: southTyrol,
    recordCount: 46012,
    preview: true,
    facts: [
      {
        key: 'records',
        label: { en: 'Records', it: 'Record', de: 'Datensätze' },
        value: 46012,
      },
    ],
  },
  {
    id: 'museums.pois',
    title: text('Museums', 'Musei', 'Museen'),
    providers: [idm],
    standard: 'opendatahub-content',
    version: 'v1',
    entity: 'ODHActivityPoi',
    mediaType: 'application/json',
    nature: 'static',
    accessURL:
      'https://tourism.api.opendatahub.com/v1/ODHActivityPoi?tagfilter=museums',
    accessService: 'opendatahub-content-api',
    bbox: southTyrol,
    recordCount: 112,
    preview: true,
    facts: [{ key: 'records', label: { en: 'Records' }, value: 112 }],
  },
  {
    id: 'bike-sharing.bolzano',
    title: text(
      'Bike sharing Bolzano (GBFS)',
      'Bike sharing Bolzano (GBFS)',
      'Bike-Sharing Bozen (GBFS)',
    ),
    providers: [provider('Municipality of Bolzano')],
    standard: 'gbfs',
    version: '2.1',
    mediaType: 'application/json',
    nature: 'realtime',
    accessURL: 'https://gbfs.otp.opendatahub.com/bz/2.1/gbfs.json',
    bbox: bolzano,
    facts: [{ key: 'stations', label: { en: 'Stations' }, value: 34 }],
  },
  {
    id: 'bike-sharing.merano',
    title: text('Bike sharing Merano (GBFS)'),
    providers: [provider('Municipality of Merano')],
    standard: 'gbfs',
    version: '2.1',
    mediaType: 'application/json',
    nature: 'realtime',
    accessURL: 'https://gbfs.otp.opendatahub.com/me/2.1/gbfs.json',
    bbox: merano,
  },
  {
    id: 'skyalps-flights.gtfs',
    title: text('SkyAlps flight schedule (GTFS)'),
    providers: [provider('SkyAlps', 'CC0-1.0', noi)],
    standard: 'gtfs',
    mediaType: 'application/zip',
    nature: 'static',
    accessURL: 'https://gtfs.api.opendatahub.com/v1/dataset/skyalps/raw',
    bbox: [8.5, 41.8, 16.0, 52.4],
    temporal: { start: '2026-03-29T00:00:00Z', end: '2026-10-24T23:59:59Z' },
    preview: true,
  },
  timeseries(
    'skyalps-flights.timeseries',
    'SkyAlps flights, inventory',
    [provider('SkyAlps', 'CC0-1.0', noi)],
    'Flight',
    [8.5, 41.8, 16.0, 52.4],
    16,
  ),
]

interface DatasetSeed {
  id: string
  detail: Detail
  categories: Category[]
  tags: string[]
  aliases?: string[]
  dataServices?: string[]
}

const datasetSeeds: DatasetSeed[] = [
  {
    id: 'sta-public-transport',
    detail: {
      en: {
        title: 'South Tyrol public transport',
        description:
          'Timetables and live trip updates of every bus, train and cable car in South Tyrol, as GTFS, GTFS-RT, NeTEx and SIRI.',
      },
      it: {
        title: 'Trasporto pubblico Alto Adige',
        description:
          'Orari e aggiornamenti in tempo reale di autobus, treni e funivie in Alto Adige.',
      },
      de: {
        title: 'Öffentlicher Verkehr Südtirol',
        description:
          'Fahrpläne und Echtzeitdaten aller Busse, Züge und Seilbahnen in Südtirol.',
      },
    },
    categories: ['mobility'],
    tags: ['transport', 'mobility', 'public-transport'],
    dataServices: ['sta-journey-planner'],
  },
  {
    id: 'parking-stations',
    detail: catalogExamples.getDataset.detail as Detail,
    categories: ['mobility'],
    aliases: ['178ea911-cc54-418e-b42e-52cad18f1ec1'],
    tags: ['transport', 'mobility', 'parking'],
    dataServices: ['opendatahub-timeseries-api'],
  },
  {
    id: 'parking-sensors',
    detail: text(
      'Parking sensors',
      'Sensori di parcheggio',
      'Parksensoren',
      'Single parking spaces with an occupancy sensor, with their latest state.',
    ),
    categories: ['mobility'],
    tags: ['transport', 'mobility', 'parking'],
    dataServices: ['opendatahub-timeseries-api'],
  },
  {
    id: 'e-charging-stations',
    detail: text(
      'E-charging stations',
      'Stazioni di ricarica',
      'E-Ladestationen',
      'Charging points for electric vehicles in South Tyrol from every network operator, with the retired Route220 network as an archive.',
    ),
    categories: ['mobility'],
    tags: ['transport', 'mobility', 'e-mobility', 'charging'],
    dataServices: ['opendatahub-timeseries-api'],
  },
  {
    id: 'air-quality',
    detail: text(
      'Air quality',
      'Qualità dell’aria',
      'Luftqualität',
      'Measurements of nitrogen dioxide, ozone and particulate matter from the environmental agencies of Bolzano and Trento and the A22 motorway.',
    ),
    categories: ['environment'],
    tags: ['environment', 'air-quality'],
    dataServices: ['opendatahub-timeseries-api'],
  },
  {
    id: 'activities-and-pois',
    detail: text(
      'Activities and points of interest',
      'Attività e punti di interesse',
      'Aktivitäten und Sehenswürdigkeiten',
      'Hiking trails, ski lifts, museums and other points of interest across South Tyrol from every source.',
    ),
    categories: ['tourism', 'environment'],
    tags: ['tourism', 'poi'],
    dataServices: ['opendatahub-content-api'],
  },
  {
    id: 'museums',
    detail: text(
      'Museums',
      'Musei',
      'Museen',
      'Museums of South Tyrol, a curated subset of the activities and points of interest.',
    ),
    categories: ['tourism'],
    aliases: ['0b9e8ba5-7b7c-4f4d-9c1a-1a6f2e6c3d10'],
    tags: ['tourism', 'museums'],
    dataServices: ['opendatahub-content-api'],
  },
  {
    id: 'bike-sharing',
    detail: text(
      'Bike sharing Bolzano and Merano',
      'Bike sharing Bolzano e Merano',
      'Bike-Sharing Bozen und Meran',
      'Stations and available bikes of the municipal bike sharing schemes as GBFS feeds.',
    ),
    categories: ['mobility'],
    tags: ['transport', 'mobility', 'bike-sharing'],
  },
  {
    id: 'skyalps-flights',
    detail: text(
      'SkyAlps flights',
      'Voli SkyAlps',
      'SkyAlps-Flüge',
      'Scheduled flights from Bolzano airport as GTFS and as timeseries of flight events.',
    ),
    categories: ['mobility'],
    tags: ['transport', 'mobility', 'flights'],
  },
]

export const dataServiceFixtures: DataService[] = [
  {
    ...catalogExamples.getDataService,
    maxPageSize: 200,
    servesDatasets: [
      'parking-stations',
      'parking-sensors',
      'e-charging-stations',
      'air-quality',
      'skyalps-flights',
    ],
  } as DataService,
  {
    id: 'opendatahub-content-api',
    detail: {
      en: {
        title: 'Open Data Hub content API',
        description:
          'Tourism and other content records with their translations.',
      },
    },
    hasLanguage: ['en'],
    endpointURL: 'https://tourism.api.opendatahub.com/v1',
    endpointDescription:
      'https://tourism.api.opendatahub.com/swagger/v1/swagger.json',
    authentication: 'optional',
    documentation:
      'https://docs.opendatahub.com/use-data/content-api/reference',
    servesDatasets: ['activities-and-pois', 'museums'],
  },
  {
    id: 'sta-journey-planner',
    detail: { en: { title: 'STA journey planner (EFA)' } },
    hasLanguage: ['en'],
    endpointURL: 'https://efa.sta.bz.it/apb',
    authentication: 'none',
    servesDatasets: ['sta-public-transport'],
  },
]

const databrowser = catalogExamples.listTools.items[0] as Tool

export const toolFixtures: Tool[] = [
  {
    ...databrowser,
    appliesTo: {
      standards: ['opendatahub-content', 'opendatahub-timeseries'],
      natures: [],
    },
  },
  {
    id: 'gtfs-viewer',
    detail: {
      en: {
        title: 'Inspect the GTFS feed',
        description: 'Open the feed in the GTFS validator web interface.',
      },
    },
    hasLanguage: ['en'],
    icon: 'http://localhost:8000/favicon-32x32.png',
    urlTemplate: 'https://gtfs-validator.mobilitydata.org/?url={accessURL}',
    appliesTo: { standards: ['gtfs'], natures: ['static'] },
  },
]

export const schemaFixture: DistributionSchema =
  catalogExamples.getDistributionSchema as DistributionSchema

export const partFixtures: Part[] = Array.from({ length: 36 }, (_, index) => {
  const year = 2019 + Math.floor(index / 12)
  const month = String((index % 12) + 1).padStart(2, '0')
  const last = new Date(Date.UTC(year, (index % 12) + 1, 0)).getUTCDate()
  return {
    key: `${year}/${year}-${month}.json.gz`,
    period: { from: `${year}-${month}-01`, to: `${year}-${month}-${last}` },
    size: 1_200_000 + index * 13_507,
    sha256: (
      index.toString(16).padStart(2, '0') +
      '3a7bd3e2360a3d29eea436fcfb7e44c735d117c42d1c1835420b6b9942dd4f'
    ).slice(0, 64),
    downloadURL: `http://localhost:8000/opendatahub-served/archive/e-charging-stations/${year}/${year}-${month}.json.gz`,
  }
})

const formatPipeline: Record<StandardName, EnhancementSlice['pipeline']> = {
  gtfs: 'gtfs',
  netex: 'netex',
  'gtfs-rt': 'gtfs-rt',
  siri: 'siri',
  gbfs: 'gbfs',
  'opendatahub-timeseries': 'timeseries',
  'opendatahub-content': 'content',
}

function jobId(index: number) {
  return `0193a4c2-7d1e-7b3a-9c41-${index.toString(16).padStart(12, '0')}`
}

const sourceVersion =
  'sha256:9f2c1e7a4b8d3f6e0a5c2b9d8e7f1a3c4b6d5e8f0a1b2c3d4e5f6a7b8c9d0e1f'

function slicesFor(
  distribution: Distribution,
  index: number,
): EnhancementSlice[] {
  const pipeline = formatPipeline[distribution.standard.name]
  const failed = distribution.health === 'unreachable'
  const format: EnhancementSlice = {
    distributionId: distribution.id,
    pipeline,
    jobId: jobId(index * 10 + 1),
    pipelineVersion: '1.4.0+flow.7',
    sourceVersion,
    status: failed ? 'failed' : 'ok',
    enhancedAt: '2026-11-20T08:16:40Z',
    facts: distribution.enhancement.facts,
  }
  if (failed) format.error = 'no snapshot: the source did not answer'
  if (distribution.enhancement.bbox) {
    format.bbox = distribution.enhancement.bbox
    format.hull = boxArea(distribution.enhancement.bbox)
  }
  if (distribution.enhancement.timeseries)
    format.timeseries = distribution.enhancement.timeseries
  const fetch: EnhancementSlice = {
    distributionId: distribution.id,
    pipeline: 'fetch',
    jobId: jobId(index * 10 + 2),
    pipelineVersion: '1.2.0+flow.3',
    sourceVersion,
    status: failed ? 'failed' : 'ok',
    enhancedAt: '2026-11-20T08:15:39Z',
    facts: [],
    modified: '2026-11-19T22:00:00Z',
  }
  if (failed) fetch.error = 'GET: dial tcp: i/o timeout'
  return [fetch, format]
}

export interface MockCatalog {
  providers: Map<string, RegisteredProvider>
  datasets: Map<
    string,
    Omit<Dataset, 'distributions' | 'dataServices'> & { dataServices: string[] }
  >
  distributions: Map<string, Distribution>
  dataServices: Map<string, DataService>
  tools: Map<string, Tool>
  slices: Map<string, EnhancementSlice[]>
  timeseries: Map<string, Timeseries>
  projected: Set<string>
}

function unique<T>(values: T[]) {
  return [...new Set(values)]
}

// Mirrors the projection rules of PLAN §2.4 so the mock datasets look projected.
export function project(
  dataset: MockCatalog['datasets'] extends Map<string, infer D> ? D : never,
  distributions: Distribution[],
) {
  const live = distributions.filter((item) => item.lifecycle !== 'retired')
  const boxes = live
    .map((item) => item.enhancement.bbox)
    .filter((box): box is number[] => Boolean(box))
  const starts = live
    .map((item) => item.enhancement.temporal?.start)
    .filter(Boolean) as string[]
  const ends = live.map((item) => item.enhancement.temporal?.end)
  const ongoing = live.some(
    (item) => item.nature !== 'archive' && item.lifecycle === 'supported',
  )
  const projected = { ...dataset }
  const providers = live.flatMap((item) => item.providers)
  const owners = new Map<string, ProviderRef>()
  for (const entry of providers) {
    if (entry.provider)
      owners.set(entry.provider.id ?? entry.provider.name ?? '', entry.provider)
  }
  projected.owners = [...owners.values()].sort((a, b) =>
    (a.name ?? '').localeCompare(b.name ?? ''),
  )
  projected.licenses = unique(
    providers.map((item) => item.license).filter(Boolean) as string[],
  ).sort()
  projected.standards = unique(live.map((item) => item.standard.name))
  projected.mediaTypes = unique(live.map((item) => item.mediaType))
  projected.natures = unique(live.map((item) => item.nature))
  const closed = live.filter((item) =>
    item.providers.some((provider) => provider.closed),
  ).length
  if (live.length === 0) delete projected.access
  else
    projected.access =
      closed === 0 ? 'open' : closed === live.length ? 'closed' : 'partly'
  const lifecycle = (['supported', 'beta', 'deprecated'] as const).find(
    (value) => live.some((item) => item.lifecycle === value),
  )
  if (lifecycle) projected.lifecycle = lifecycle
  else delete projected.lifecycle
  const series = unique(
    live.flatMap((item) =>
      (item.enhancement.timeseries ?? []).map((entry) => entry.name),
    ),
  ).sort()
  if (series.length) projected.timeseries = series
  else delete projected.timeseries
  if (boxes.length) {
    projected.bbox = [
      Math.min(...boxes.map((box) => box[0]!)),
      Math.min(...boxes.map((box) => box[1]!)),
      Math.max(...boxes.map((box) => box[2]!)),
      Math.max(...boxes.map((box) => box[3]!)),
    ]
  } else delete projected.bbox
  if (starts.length) {
    const end =
      ongoing || ends.some((value) => !value)
        ? undefined
        : (ends as string[]).sort().at(-1)
    projected.temporal = { start: starts.sort()[0]!, ...(end ? { end } : {}) }
  } else delete projected.temporal
  const previews = live.filter(
    (item) => item.nature !== 'realtime' && item.enhancement.preview,
  )
  if (previews.length) {
    const keys = previews.map((item) => item.id).join(',')
    projected.preview = {
      tiles: `http://localhost:8000/tiles/layers/{z}/{x}/{y}.pbf?keys=${keys}&operationmode=pointsandtracks&displaytracksonzoomlevel=0`,
      layers: unique(
        previews.flatMap((item) => item.enhancement.preview!.layers),
      ),
      minzoom: Math.min(
        ...previews.map((item) => item.enhancement.preview!.minzoom),
      ),
      maxzoom: Math.max(
        ...previews.map((item) => item.enhancement.preview!.maxzoom),
      ),
    }
  } else delete projected.preview
  projected.modified = '2026-11-19T22:00:00Z'
  return projected
}

// Mirrors the timeseries-index pipeline (ADR 0023) over the non-retired distributions.
export function indexTimeseries(
  distributions: Distribution[],
): Map<string, Timeseries> {
  const index = new Map<string, Timeseries>()
  const live = distributions
    .filter((item) => item.lifecycle !== 'retired')
    .sort((a, b) => a.id.localeCompare(b.id))
  for (const item of live) {
    for (const entry of item.enhancement.timeseries ?? []) {
      const found = index.get(entry.name) ?? {
        name: entry.name,
        unit: entry.unit,
        type: entry.type,
        ...(entry.description ? { description: entry.description } : {}),
        periods: [],
        stationTypes: [],
        datasets: 0,
        distributions: [],
      }
      found.distributions.push({
        id: item.id,
        datasetId: item.datasetId,
        title: { en: item.detail.en.title },
        stationType: item.standard.entity ?? '',
        nature: item.nature,
        period: entry.period,
      })
      found.periods = unique([...found.periods, entry.period]).sort(
        (a, b) => a - b,
      )
      found.stationTypes = unique([
        ...found.stationTypes,
        item.standard.entity ?? '',
      ])
        .filter(Boolean)
        .sort()
      found.datasets = unique(
        found.distributions.map((distribution) => distribution.datasetId),
      ).length
      index.set(entry.name, found)
    }
  }
  return new Map([...index.entries()].sort((a, b) => a[0].localeCompare(b[0])))
}

export function buildCatalog(): MockCatalog {
  const distributions = new Map(
    distributionSeeds.map((seed) => [seed.id, makeDistribution(seed)]),
  )
  const datasets: MockCatalog['datasets'] = new Map()
  for (const seed of datasetSeeds) {
    const base = {
      id: seed.id,
      aliases: seed.aliases ?? [],
      detail: seed.detail,
      hasLanguage: Object.keys(seed.detail) as Dataset['hasLanguage'],
      categories: seed.categories,
      tags: seed.tags,
      owners: [],
      licenses: [],
      standards: [],
      mediaTypes: [],
      natures: [],
      dataServices: seed.dataServices ?? [],
    }
    const own = [...distributions.values()].filter(
      (item) => item.datasetId === seed.id,
    )
    datasets.set(seed.id, project(base, own))
  }
  const slices = new Map<string, EnhancementSlice[]>()
  ;[...distributions.values()].forEach((distribution, index) => {
    slices.set(distribution.id, slicesFor(distribution, index + 1))
  })
  return {
    providers: new Map(
      providerFixtures.map((item) => [item.id, structuredClone(item)]),
    ),
    datasets,
    distributions,
    dataServices: new Map(
      dataServiceFixtures.map((item) => [item.id, structuredClone(item)]),
    ),
    tools: new Map(
      toolFixtures.map((item) => [item.id, structuredClone(item)]),
    ),
    slices,
    timeseries: indexTimeseries([...distributions.values()]),
    projected: new Set(
      [...datasets.keys()].filter((id) => id !== 'skyalps-flights'),
    ),
  }
}
