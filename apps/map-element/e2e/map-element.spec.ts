import { expect, test } from '@playwright/test'
import { stubWorld } from './support.ts'

const live = 'sta-public-transport.gtfs-rt-vehicle-positions-json'

test.describe('the odh-map-view element on its demo page', () => {
  test('lists the datasets, draws the ones named by the page and reads the live feed beside them', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(
      map.getByRole('checkbox', { name: /Public transport/ }).first(),
    ).toBeChecked()
    await expect(
      map.getByRole('checkbox', { name: /Parking stations/ }),
    ).not.toBeChecked()
    await expect(
      map
        .getByText('2 of 2 shown on the map')
        .or(map.getByText('1 of 2 shown on the map')),
    ).toBeVisible()
    await expect(
      map.getByText(/3 vehicles on GTFS-RT vehicle positions/),
    ).toBeVisible()
    expect(seen.feeds).toEqual(['https://gtfs.example/vehicle-positions'])
    await expect.poll(() => seen.tiles.length).toBeGreaterThan(0)
    expect(
      seen.tiles.every((url) =>
        url.includes('keys=sta-public-transport.gtfs-static'),
      ),
    ).toBe(true)
  })

  test('offers the live feeds of a dataset under it, only those a browser can read', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    const feeds = page
      .locator('#local')
      .getByRole('list', { name: 'Live feeds of Public transport' })
    await expect(feeds.getByRole('checkbox')).toHaveCount(1)
    await expect(
      feeds.getByRole('checkbox', { name: /vehicle positions/i }),
    ).toBeChecked()
  })

  test('shows the details of a vehicle with the tool actions of the catalog and tells the page', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(map.getByText(/3 vehicles/)).toBeVisible()
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '213' })
      .click()
    const details = map.getByRole('dialog')
    await expect(details.getByRole('heading', { name: '213' })).toBeVisible()
    await expect(
      details.getByText(
        'Belongs to Public transport, GTFS-RT vehicle positions',
      ),
    ).toBeVisible()
    const tool = details.getByRole('link', { name: 'Open in the Databrowser' })
    await expect(tool).toHaveAttribute(
      'href',
      `https://databrowser.example/d/${live}/records/490`,
    )
    await expect(tool).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(
      details.getByRole('link', {
        name: 'Open this distribution in the catalog',
      }),
    ).toHaveAttribute(
      'href',
      `http://discovery.localhost:8800/distributions/${live}`,
    )
  })

  test('hands the destination to the page when it takes the event', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document
        .getElementById('local')!
        .addEventListener('odh-widget-navigate', (event) => {
          event.preventDefault()
          document.getElementById('log')!.textContent =
            `navigate ${(event as CustomEvent).detail.url}`
        }),
    )
    const map = page.locator('#local')
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('421')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '421' })
      .click()
    await map.getByRole('link', { name: 'Open in the Databrowser' }).click()
    await expect(page.locator('#log')).toHaveText(
      `navigate https://databrowser.example/d/${live}/records/5310`,
    )
  })

  test('keeps the last positions and says so when the feed fails, with a way to read again', async ({
    page,
  }) => {
    await stubWorld(page, { feedStatus: 503 })
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(map.getByText(/could not be read/)).toBeVisible()
    await expect(
      map.getByText(/https:\/\/gtfs\.example\/vehicle-positions/),
    ).toBeVisible()
    await expect(map.getByRole('button', { name: 'Read now' })).toBeVisible()
  })

  test('switches a dataset on and off and tells the page which layers are on', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    const changes: unknown[] = []
    await page.exposeFunction('record', (detail: unknown) =>
      changes.push(detail),
    )
    await page.evaluate(() =>
      document
        .getElementById('local')!
        .addEventListener('odh-widget-change', (event) =>
          (window as unknown as { record: (d: unknown) => void }).record(
            (event as CustomEvent).detail,
          ),
        ),
    )
    const map = page.locator('#local')
    const rail = map.getByRole('complementary', { name: 'Datasets' })
    await rail.getByText('Parking stations', { exact: true }).click()
    await expect
      .poll(() => changes)
      .toContainEqual({
        layers: ['sta-public-transport', live, 'parking-stations'],
      })
    await expect
      .poll(() =>
        seen.tiles.some((url) => url.includes('parking-stations.inventory')),
      )
      .toBe(true)
    await rail.getByText('Parking stations', { exact: true }).click()
    await expect
      .poll(() => changes)
      .toContainEqual({
        layers: ['sta-public-transport', live],
      })
  })

  test('speaks Italian when the page says so', async ({ page }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document.getElementById('local')!.setAttribute('lang', 'it'),
    )
    const map = page.locator('#local')
    await expect(map.getByRole('heading', { name: 'Dataset' })).toBeVisible()
    await expect(
      map.getByRole('checkbox', { name: /Trasporto pubblico/ }),
    ).toBeVisible()
  })

  test('has no details panel when the page keeps them to itself', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document.getElementById('local')!.setAttribute('detail', 'none'),
    )
    const map = page.locator('#local')
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('421')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '421' })
      .click()
    await expect(map.getByRole('dialog')).toBeHidden()
  })

  test('draws a distribution the page names even when its dataset is not switched on', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() => {
      const element = document.getElementById('local') as HTMLElement & {
        config: unknown
      }
      element.config = { layers: ['sta-public-transport.gtfs-static'] }
    })
    await expect
      .poll(() =>
        seen.tiles.some((url) =>
          url.includes('keys=sta-public-transport.gtfs-static'),
        ),
      )
      .toBe(true)
    const rail = page
      .locator('#local')
      .getByRole('complementary', { name: 'Datasets' })
    await expect(
      rail.getByRole('checkbox', { name: /GTFS timetable/ }),
    ).toBeChecked()
  })

  test('draws the live vehicles on an empty base map when the base map cannot be had, and tells the page', async ({
    page,
  }) => {
    await stubWorld(page, { baseMapFails: true })
    await page.addInitScript(() => {
      document.addEventListener('odh-widget-error', (event) => {
        ;(window as { __errors?: unknown[] }).__errors ??= []
        ;(window as { __errors?: unknown[] }).__errors!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(map.getByText(/3 vehicles on /)).toBeVisible()
    await expect(
      map.getByText('The base map could not be loaded'),
    ).toBeVisible()
    await expect(map.getByText('The map could not be loaded.')).toHaveCount(0)
    await map.getByRole('button', { name: 'Places' }).click()
    await expect(map.getByText('3 of 3 places in view')).toBeVisible()
    const errors = await page.evaluate(
      () => (window as { __errors?: { code?: string }[] }).__errors ?? [],
    )
    expect(errors.map((error) => error.code)).toContain('base-map')
  })
})
