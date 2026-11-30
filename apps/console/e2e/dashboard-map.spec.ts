import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import {
  placed,
  stubBaseMap,
  stubMapStyle,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  signInAs,
  withLanguages,
} from './support.ts'

// The map widget is the map element of the webcomponent store: a static network and live vehicles
// on one map, details with the catalog's tools. The catalog and the store are the local stack's;
// the two feeds, which are the Open Data Hub's, are answered from recorded samples.
const persona = 'user'

const sample = (name: string) =>
  readFileSync(
    new URL(
      `../../../packages/catalog-ui/test/samples/${name}`,
      import.meta.url,
    ),
    'utf8',
  )

const cors = { 'access-control-allow-origin': '*' }

async function stubFeeds(page: Page) {
  const asked: string[] = []
  await page.route(
    'https://gtfs.api.opendatahub.com/v1/realtime/**',
    (route) => {
      asked.push(route.request().url())
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'application/json',
        body: sample('gtfs-rt-vehicle-positions.json'),
      })
    },
  )
  await page.route('https://siri.api.opendatahub.com/**', (route) => {
    asked.push(route.request().url())
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/xml',
      body: sample('siri-vm.xml'),
    })
  })
  return asked
}

test.describe('the map widget of the dashboard', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  test('shows a static network and its live vehicles on one map, and the details of a vehicle', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await stubMapStyle(page)
    const feeds = await stubFeeds(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
      placed(
        'map',
        'odh-map-view',
        {
          title: 'STA public transport',
          layers: [
            'sta-public-transport',
            'sta-public-transport.gtfs-rt-vehicle-positions-json',
          ],
        },
        { x: 0, y: 0, w: 12, h: 8 },
      ),
    ])
    await page.reload()

    const map = page.locator('odh-map-view')
    await expect(map.locator('.maplibregl-canvas')).toBeVisible()
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    expect(feeds).toEqual([
      'https://gtfs.api.opendatahub.com/v1/realtime/sta-time-tables/vehicle-positions',
    ])
    const rail = map.getByRole('complementary', { name: 'Datasets' })
    await expect(rail.getByText('Public transport').first()).toBeVisible()

    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: /^213 .*vehicle positions/i })
      .click()
    const details = map.getByRole('dialog')
    await expect(details.getByRole('heading', { name: '213' })).toBeVisible()
    await expect(details.getByText('Belongs to ')).toBeVisible()
    await expect(
      details.getByRole('link', {
        name: 'Open this distribution in the catalog',
      }),
    ).toHaveAttribute(
      'href',
      'http://discovery.localhost:8800/distributions/sta-public-transport.gtfs-rt-vehicle-positions-json',
    )
  })

  test('offers the live feeds of a dataset in its rail and reads one when it is switched on', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await stubMapStyle(page)
    const feeds = await stubFeeds(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
      placed(
        'map',
        'odh-map-view',
        { title: 'STA public transport', layers: ['sta-public-transport'] },
        { x: 0, y: 0, w: 12, h: 8 },
      ),
    ])
    await page.reload()
    const map = page.locator('odh-map-view')
    const live = map.getByRole('list', {
      name: 'Distributions of STA public transport',
    })
    // The JSON feed, the protobuf feed and the SIRI feed switch; the alerts and updates only list.
    await expect(live.getByRole('checkbox')).toHaveCount(3)
    const alerts = live.getByRole('listitem').filter({ hasText: /SIRI SX/i })
    await expect(alerts).toContainText('Not on the map')
    await expect(alerts.getByRole('checkbox')).toHaveCount(0)
    await expect(
      alerts.getByRole('link', { name: /Open the page of/i }),
    ).toHaveAttribute('href', /\/distributions\/sta-public-transport\.siri-sx$/)
    expect(feeds).toEqual([])
    await live
      .getByText(/vehicle positions/i)
      .first()
      .click()
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    expect(feeds).toHaveLength(1)
  })

  test('still draws the live vehicles when the base map cannot be loaded, and says so', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await stubBaseMap(page)
    await stubFeeds(page)
    await page.addInitScript(() => {
      document.addEventListener('odh-widget-error', (event) => {
        ;(window as { __errors?: unknown[] }).__errors ??= []
        ;(window as { __errors?: unknown[] }).__errors!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
      placed(
        'map',
        'odh-map-view',
        {
          title: 'Public transport',
          layers: ['sta-public-transport.gtfs-rt-vehicle-positions-json'],
        },
        { x: 0, y: 0, w: 12, h: 8 },
      ),
    ])
    await page.reload()

    const map = page.locator('odh-map-view')
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await expect(
      map.getByText('The base map could not be loaded'),
    ).toBeVisible()
    await expect(map.getByText('The map could not be loaded.')).toHaveCount(0)
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await expect(
      map
        .getByRole('list', { name: 'Matching places' })
        .getByRole('button', { name: /^213 .*vehicle positions/i }),
    ).toBeVisible()
    const errors = await page.evaluate(
      () => (window as { __errors?: { code?: string }[] }).__errors ?? [],
    )
    expect(errors.map((error) => error.code)).toContain('base-map')
  })
})
