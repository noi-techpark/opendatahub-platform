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

function series(url: URL) {
  const wanted = (url.searchParams.get('where') ?? '').match(/"(\d+)"/g) ?? []
  const rows = wanted.flatMap((quoted) =>
    [0, 1, 2, 3, 4, 5].map((hour) => ({
      scode: quoted.replaceAll('"', ''),
      sname: stations.find((s) => `"${s.scode}"` === quoted)?.sname ?? quoted,
      mvalue: 40 + hour * 7 + (Number(quoted.replaceAll('"', '')) % 10),
      mvalidtime: `2026-11-24 ${String(10 + hour).padStart(2, '0')}:00:00.000+0000`,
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
  map: pinLink(consoleUrl, 'catalog', 'map', {
    title: 'Parking and charging',
    layers: ['parking-sensors'],
  })!,
  table: pinLink(consoleUrl, 'databrowser', 'table-view', {
    label: 'Hotels in Merano',
    url: 'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
  })!,
}
