import { expect } from '@playwright/test'
import type { Page, Route } from '@playwright/test'
import { pinLink } from '@opendatahub/pin'

export const consoleUrl =
  process.env.CONSOLE_URL ?? 'http://console.localhost:8800'

const cors = { 'access-control-allow-origin': '*' }

const stations = [
  { scode: '103', sname: 'P03 - Piazza Walther' },
  { scode: '105', sname: 'P05 - Laurin' },
  { scode: '106', sname: 'P06 - Lauben Parking Portici' },
]

/** A moment `hoursAgo` back, written as the API writes it: the chart draws only what lies in its period. */
const apiTime = (hoursAgo: number) =>
  new Date(Date.now() - hoursAgo * 3_600_000)
    .toISOString()
    .replace('T', ' ')
    .replace('Z', '+0000')

function series(url: URL) {
  const wanted = (url.searchParams.get('where') ?? '').match(/"(\d+)"/g) ?? []
  const rows = wanted.flatMap((quoted) =>
    [0, 1, 2, 3, 4, 5].map((hour) => ({
      scode: quoted.replaceAll('"', ''),
      sname: stations.find((s) => `"${s.scode}"` === quoted)?.sname ?? quoted,
      mvalue: 40 + hour * 7 + (Number(quoted.replaceAll('"', '')) % 10),
      mvalidtime: apiTime(6 - hour),
    })),
  )
  return { offset: 0, limit: -1, data: rows }
}

/**
 * Answers the public timeseries API from the page, so the specs neither depend on it nor use up
 * its anonymous quota. The requests are recorded for assertions on their syntax.
 */
export async function stubTimeseriesApi(page: Page) {
  const urls: string[] = []
  await page.route(
    'https://mobility.api.opendatahub.com/**',
    (route: Route) => {
      const url = new URL(route.request().url())
      urls.push(url.toString())
      const stationList = /\/v2\/flat\/[A-Za-z]+$/.test(url.pathname)
      const needle = /sname\.ire\.([^,&]*)/.exec(url.search)?.[1]?.toLowerCase()
      const body = stationList
        ? {
            offset: 0,
            limit: 200,
            data: stations.filter(
              (s) =>
                !needle ||
                s.sname.toLowerCase().includes(decodeURIComponent(needle)),
            ),
          }
        : series(url)
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })
    },
  )
  return urls
}

/** The base map is a third party's; the widgets must work, and the page stay quiet, without it. */
export async function stubBaseMap(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort())
}

/** A style the base map's host would answer: enough for the map to load and ask for the layers' tiles. */
export async function stubMapStyle(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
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
    }),
  )
}

export const links = {
  chart: pinLink(consoleUrl, 'analytics', 'chart', {
    title: 'Free places, Bolzano',
    stationType: 'ParkingStation',
    stations: ['105', '106'],
    dataType: 'free',
    period: '3d',
    aggregation: 'hour',
    statistic: 'mean',
  })!,
  databrowserChart: pinLink(consoleUrl, 'databrowser', 'chart', {
    title: 'Free places, two stations',
    range: { preset: '24h' },
    series: ['105', '106'].map((station) => ({
      distribution: 'parking-stations.bolzano.static',
      stationType: 'ParkingStation',
      station,
      dataType: 'free',
    })),
  })!,
  map: pinLink(consoleUrl, 'catalog', 'map', {
    title: 'Parking and charging',
    layers: ['parking-sensors'],
  })!,
  table: pinLink(consoleUrl, 'databrowser', 'table-view', {
    label: 'Hotels in Merano',
    url: 'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
  })!,
}

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

/** A stored widget with the same place on every breakpoint's grid, for a spec that writes a dashboard. */
export function placed(
  id: string,
  type: string,
  options: Record<string, unknown>,
  at: { x: number; y: number; w: number; h: number },
) {
  return {
    id,
    type,
    options,
    layout: {
      lg: cell(at.x, at.y, at.w, at.h),
      md: cell(0, at.y, Math.min(at.w, 6), at.h),
      xs: cell(0, at.y, 2, at.h),
    },
  }
}

/** A dashboard laid out with sections, text, a map, a chart and link buttons, for the screenshots and the checks of how they sit together. */
export const laidOut = [
  placed(
    'h1',
    'console.section-title',
    {
      title: 'Mobility in Bolzano',
      description:
        'Parking and charging, from the sensors the municipality runs.',
    },
    { x: 0, y: 0, w: 12, h: 2 },
  ),
  placed(
    'map',
    'odh-map-view',
    { title: 'Parking and charging', layers: ['parking-sensors'] },
    { x: 0, y: 2, w: 8, h: 5 },
  ),
  placed(
    't1',
    'console.text',
    {
      text: 'The map shows the sensors the catalogue holds. Figures for the last hour can still change.',
    },
    { x: 8, y: 2, w: 4, h: 2 },
  ),
  placed(
    'l1',
    'console.link',
    {
      title: 'Open the data',
      description: 'Every parking station the sensors report.',
      label: 'Parking stations',
      url: 'http://databrowser.localhost:8800/dataset/table/mobility/ParkingStation',
    },
    { x: 8, y: 4, w: 4, h: 3 },
  ),
  placed(
    'h2',
    'console.section-title',
    { title: 'Free places over time', description: '' },
    { x: 0, y: 7, w: 12, h: 1 },
  ),
  placed(
    'chart',
    'odh-timeseries-chart',
    {
      title: 'Free places, Bolzano',
      stationType: 'ParkingStation',
      stations: ['105', '106'],
      dataType: 'free',
    },
    { x: 0, y: 8, w: 8, h: 4 },
  ),
  placed(
    'l2',
    'console.link',
    {
      title: 'Stays',
      label: 'Accommodation',
      url: 'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation',
    },
    { x: 8, y: 8, w: 4, h: 3 },
  ),
  placed(
    'l3',
    'console.link',
    {
      title: 'Charging',
      label: 'Charging stations',
      url: 'http://databrowser.localhost:8800/dataset/table/mobility/EChargingStation',
    },
    { x: 8, y: 11, w: 4, h: 3 },
  ),
]

/** The rail of Add widget: beside the grid, not modal, so the dashboard stays the preview. */
export const addRail = (page: Page) =>
  page.getByRole('dialog', { name: 'Add a widget' })

/**
 * Opens Add widget from the toolbar and places a curated widget in the dashboard; the rail then
 * edits it in place, and Add to dashboard keeps it.
 */
export async function placeWidget(page: Page, title: string) {
  await page.getByRole('button', { name: 'Add widget' }).first().click()
  const rail = addRail(page)
  await rail
    .getByRole('button', { name: `Place ${title} in the dashboard` })
    .click()
  await expect(rail.getByTestId('draft-position')).toBeVisible()
  return rail
}
