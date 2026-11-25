import { readFileSync } from 'node:fs'
import type { Page, Route } from '@playwright/test'

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const cors = { 'access-control-allow-origin': '*' }
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    headers: cors,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })

const tiles = (key: string) =>
  `https://tiles.example/tiles/layers/{z}/{x}/{y}.pbf?keys=${key}&enableclustering=true`

const detail = (title: string) => ({ en: { title }, it: { title } })

export const transit = {
  id: 'sta-public-transport',
  detail: {
    en: { title: 'Public transport' },
    it: { title: 'Trasporto pubblico' },
  },
  hasLanguage: ['en', 'it'],
  categories: ['mobility'],
  bbox: [10.4, 46.2, 12.5, 47.0],
  preview: {
    tiles: tiles('sta-public-transport.gtfs-static'),
    layers: ['stops', 'shapes'],
    minzoom: 4,
    maxzoom: 16,
  },
  distributions: [
    {
      id: 'sta-public-transport.gtfs-static',
      datasetId: 'sta-public-transport',
      title: { en: 'GTFS timetable', it: 'Orario GTFS' },
      standard: { name: 'gtfs' },
      mediaType: 'application/zip',
      nature: 'static',
      lifecycle: 'supported',
    },
    {
      id: 'sta-public-transport.gtfs-rt-vehicle-positions-json',
      datasetId: 'sta-public-transport',
      title: {
        en: 'GTFS-RT vehicle positions',
        it: 'Posizioni veicoli GTFS-RT',
      },
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
      mediaType: 'application/json',
      nature: 'realtime',
      lifecycle: 'supported',
    },
    {
      id: 'sta-public-transport.gtfs-rt-vehicle-positions-protobuf',
      datasetId: 'sta-public-transport',
      title: { en: 'GTFS-RT as protobuf' },
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
      mediaType: 'application/x-protobuf',
      nature: 'realtime',
      lifecycle: 'supported',
    },
  ],
}

const parking = {
  id: 'parking-stations',
  detail: detail('Parking stations'),
  categories: ['mobility'],
  preview: {
    tiles: tiles('parking-stations.inventory'),
    layers: ['points'],
    minzoom: 4,
    maxzoom: 16,
  },
}

const distribution = (id: string, over: object) => ({
  id,
  datasetId: 'sta-public-transport',
  detail: detail(id),
  providers: [],
  health: 'ok',
  enhancement: { facts: [] },
  ...over,
})

const distributions: Record<string, object> = {
  'sta-public-transport.gtfs-rt-vehicle-positions-json': distribution(
    'sta-public-transport.gtfs-rt-vehicle-positions-json',
    {
      detail: { en: { title: 'GTFS-RT vehicle positions' } },
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
      mediaType: 'application/json',
      nature: 'realtime',
      accessURL: 'https://gtfs.example/vehicle-positions',
    },
  ),
  'sta-public-transport.siri-vm': distribution('sta-public-transport.siri-vm', {
    detail: { en: { title: 'SIRI vehicle monitoring' } },
    standard: { name: 'siri', entity: 'VM' },
    mediaType: 'application/xml',
    nature: 'realtime',
    accessURL: 'https://siri.example/vm?datasetId=SAD-trains',
  }),
  'sta-public-transport.gtfs-static': distribution(
    'sta-public-transport.gtfs-static',
    {
      detail: { en: { title: 'GTFS timetable' } },
      standard: { name: 'gtfs' },
      mediaType: 'application/zip',
      nature: 'static',
      accessURL: 'https://files.example/gtfs.zip',
      enhancement: { facts: [], preview: transit.preview },
    },
  ),
}

export const tools = [
  {
    id: 'databrowser',
    detail: {
      en: {
        title: 'Open in the Databrowser',
        description: 'Browse the table.',
      },
    },
    hasLanguage: ['en'],
    icon: 'https://databrowser.example/icon.svg',
    urlTemplate: 'https://databrowser.example/d/{distributionId}',
    recordUrlTemplate:
      'https://databrowser.example/d/{distributionId}/records/{recordId}',
    areaUrlTemplate:
      'https://databrowser.example/d/{distributionId}?bbox={bbox}',
    appliesTo: { standards: [], natures: ['realtime', 'static'] },
  },
]

export interface Seen {
  /** The tile requests, so a spec can tell which layers were drawn. */
  tiles: string[]
  feeds: string[]
}

/** The catalog, its tiles, the base map and the two feeds, answered by the page: no spec reads the network. */
export async function stubWorld(
  page: Page,
  options: { feedStatus?: number; baseMapFails?: boolean } = {},
) {
  const seen: Seen = { tiles: [], feeds: [] }
  await page.route('http://catalog.localhost:8800/v1/**', (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/v1/datasets') {
      return json(route, { items: [transit, parking], total: 2 })
    }
    if (path === '/v1/datasets/sta-public-transport')
      return json(route, transit)
    if (path === '/v1/tools') return json(route, { items: tools })
    const id = decodeURIComponent(path.split('/').pop() ?? '')
    if (path.startsWith('/v1/distributions/') && distributions[id]) {
      return json(route, distributions[id])
    }
    return json(route, { title: 'Not found' }, 404)
  })
  await page.route('https://tiles.example/**', (route) => {
    seen.tiles.push(route.request().url())
    return route.fulfill({ status: 204, headers: cors })
  })
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    options.baseMapFails
      ? route.abort()
      : json(route, {
          version: 8,
          sources: {},
          layers: [
            {
              id: 'background',
              type: 'background',
              paint: { 'background-color': '#eef0f3' },
            },
          ],
        }),
  )
  await page.route('https://gtfs.example/**', (route) => {
    seen.feeds.push(route.request().url())
    return options.feedStatus
      ? route.fulfill({ status: options.feedStatus, headers: cors, body: '' })
      : route.fulfill({
          status: 200,
          headers: cors,
          contentType: 'application/json',
          body: fixture('gtfs-rt-vehicle-positions.json'),
        })
  })
  await page.route('https://siri.example/**', (route) => {
    seen.feeds.push(route.request().url())
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/xml',
      body: fixture('siri-vm.xml'),
    })
  })
  await page.route('https://databrowser.example/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: 'tool' }),
  )
  return seen
}
