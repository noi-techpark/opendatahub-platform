import { expect } from '@playwright/test'
import type { Locator, Page, Route } from '@playwright/test'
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
      dataset: 'parking-stations.bolzano.static',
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
export const addRail = (page: Page) => page.getByTestId('add-widget-rail')

/** The bar a folded rail leaves on screen. */
export const railBar = (page: Page) => page.getByTestId('add-widget-bar')

/** Shows the Advanced tab of a draft in the rail. */
export async function openAdvanced(rail: Locator) {
  await rail.getByRole('tab', { name: 'Advanced' }).click()
}

/**
 * Opens Add widget from the toolbar and places a widget of the console in the dashboard; the rail
 * then finishes it in place, and Add to dashboard keeps it.
 */
export async function placeWidget(page: Page, title: string) {
  await page.getByRole('button', { name: 'Add widget' }).first().click()
  const rail = addRail(page)
  await rail
    .getByRole('button', { name: `Place ${title} in the dashboard` })
    .click()
  await expect(rail.getByRole('tab', { name: 'Basics' })).toBeVisible()
  return rail
}

/**
 * Whether a widget is wholly in view, below the sticky toolbar, and clear of the rail or sheet. The
 * smooth scroll that brings a new widget into view starts a moment after it is placed, so a spec
 * polls this rather than reading it once.
 */
export async function inFreeView(page: Page, widget: Locator, rail: Locator) {
  const [box, panel, toolbar, height] = await Promise.all([
    widget.boundingBox(),
    rail.boundingBox(),
    page.getByRole('toolbar').boundingBox(),
    page.evaluate(() => window.innerHeight),
  ])
  if (!box || !panel || !toolbar) return false
  const clear = await overlap(widget, rail)
  return (
    !clear &&
    box.y >= toolbar.y + toolbar.height - 1 &&
    box.y + box.height <= height + 1
  )
}

/** What a person sees of two boxes: whether they share any pixels. */
export async function overlap(first: Locator, second: Locator) {
  const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()])
  if (!a || !b) return false
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

/**
 * Every element that scrolls (more content than room, and overflow that scrolls), so a spec can
 * say which ones are meant to.
 */
export function scrollers(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const element of Array.from(document.querySelectorAll('*'))) {
      const style = getComputedStyle(element)
      const scrolls = /(auto|scroll)/.test(
        `${style.overflowY} ${style.overflowX}`,
      )
      const more =
        element.scrollHeight > element.clientHeight + 1 ||
        element.scrollWidth > element.clientWidth + 1
      if (scrolls && more && element.clientHeight > 0) {
        const testid = element
          .closest('[data-testid]')
          ?.getAttribute('data-testid')
        out.push(
          `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${testid ? `[${testid}]` : ''}`,
        )
      }
    }
    return out
  })
}

/** The widgets of the standard dashboard, in its order, by manifest id. */
export const standardTypes = [
  'console.section-title',
  'console.sample.requests',
  'console.sample.rate-limit',
  'console.sample.success',
  'console.sample.datasets-count',
  'console.sample.requests-per-day',
  'console.tokens',
  'console.section-title',
  'console.sample.datasets',
  'console.changelog',
  'console.section-title',
  'console.sample.new-datasets',
  'console.link',
  'console.link',
]

/** The titles of the framed widgets of the standard dashboard, in its order. */
export const standardFrames = [
  'My API requests',
  'Rate limit today',
  'Successful calls',
  'Datasets in use',
  'My requests per day',
  'Tokens',
  'Datasets I use',
  'Changelog',
  'New datasets',
  'API documentation',
  'Missing a dataset?',
]
