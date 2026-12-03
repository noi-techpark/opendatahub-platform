import { expect, test, type Page, type Route } from '@playwright/test'
import { withWildcardField } from './wildcard-schema.ts'

// Datasets and distributions of the local catalog that have geometry and tiles.
const bike = '/datasets/bike-sharing'
const parking = '/datasets/parking-stations'
const merano = '/distributions/bike-sharing.merano'
const inventory = 'parking-stations.bolzano.static'
const realtime = 'parking-stations.bolzano.timeseries'

// The static distributions of the dataset: the realtime ones are listed, with no switch.
const drawn = 10

const tileRequests = (page: Page, key: string) =>
  page.waitForRequest(
    (request) =>
      request.url().includes('/tiles/') && request.url().includes(key),
  )

/** Serves a catalog answer with some of its fields removed. */
async function without(page: Page, path: string, fields: string[]) {
  await page.route(`**${path}`, async (route: Route) => {
    const response = await route.fetch()
    const body = await response.json()
    for (const field of fields) delete body[field]
    await route.fulfill({ response, json: body })
  })
}

test.describe('geographic coverage', () => {
  test('a dataset draws its extent, with the coordinates behind a toggle', async ({
    page,
  }) => {
    await page.goto(bike)
    const panel = page.locator('section', {
      has: page.getByRole('heading', { name: 'Geographic coverage' }),
    })
    await expect(
      panel.getByRole('region', { name: 'Geographic coverage on a map' }),
    ).toBeVisible()
    await expect(panel.getByText(/West \d/)).toHaveCount(0)
    const toggle = panel.getByRole('button', { name: 'Show coordinates' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await toggle.click()
    await expect(panel.getByText(/^West 6\.0328, south 45\.4857/)).toBeVisible()
    await panel.getByRole('button', { name: 'Hide coordinates' }).click()
    await expect(panel.getByText(/West \d/)).toHaveCount(0)
  })

  test('the link to the map sits in the panel', async ({ page }) => {
    await page.goto(bike)
    const panel = page.locator('section', {
      has: page.getByRole('heading', { name: 'Geographic coverage' }),
    })
    await panel.getByRole('link', { name: 'Open the map' }).click()
    await expect(page).toHaveURL(/\/datasets\/bike-sharing\/map$/)
  })

  test('a dataset without geometry has no coverage panel, nor a map tab', async ({
    page,
  }) => {
    await without(page, '/v1/datasets/bike-sharing', ['bbox', 'preview'])
    await page.goto(bike)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bike sharing' }),
    ).toBeVisible()
    await expect(page.getByText('Geographic coverage')).toHaveCount(0)
    await expect(page.getByText('No distribution has geometry')).toHaveCount(0)
    await expect(
      page.getByRole('navigation', { name: 'Dataset sections' }),
    ).toHaveCount(0)
  })

  test('a distribution shows its extent as a map and no coordinates in its facts', async ({
    page,
  }) => {
    await page.goto(merano)
    await expect(
      page.getByRole('heading', { name: 'Geographic coverage' }),
    ).toBeVisible()
    await expect(page.getByText('Bounding box')).toHaveCount(0)
    await expect(page.getByText(/46\.6564/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Show coordinates' }).click()
    await expect(page.getByText(/46\.6564/)).toBeVisible()
  })
})

test.describe('details without an answer are left out', () => {
  test('no time coverage, no "Unknown", no note about the distributions', async ({
    page,
  }) => {
    await without(page, '/v1/datasets/bike-sharing', ['temporal'])
    await without(page, '/v1/distributions/bike-sharing.merano', ['temporal'])
    await page.goto(bike)
    await expect(page.getByText('Last updated').first()).toBeVisible()
    await expect(page.getByText('Time coverage')).toHaveCount(0)
    await expect(page.getByText('Across all distributions')).toHaveCount(0)
    await page.goto(merano)
    await expect(page.getByText('Updated', { exact: true })).toBeVisible()
    await expect(page.getByText('Time covered')).toHaveCount(0)
    await expect(page.getByText('Not applicable')).toHaveCount(0)
  })

  test('a time coverage that exists is shown', async ({ page }) => {
    await page.goto('/datasets/sta-public-transport')
    await expect(page.getByText('Time coverage')).toBeVisible()
    await expect(page.getByText(/^Since 20\d\d$/)).toBeVisible()
  })

  test('the distribution actions carry no note', async ({ page }) => {
    await page.goto(merano)
    await expect(
      page.getByRole('link', { name: 'Open the data' }),
    ).toBeVisible()
    await expect(
      page.getByText('Actions apply to this distribution'),
    ).toHaveCount(0)
  })
})

test.describe('the map of a dataset', () => {
  test('lists only the distributions with geometry, all on, and draws them', async ({
    page,
  }) => {
    const first = tileRequests(page, 'parking-stations.')
    await page.goto(parking)
    await page
      .getByRole('navigation', { name: 'Dataset sections' })
      .getByRole('link', { name: 'Map' })
      .click()
    await expect(page).toHaveURL(/\/datasets\/parking-stations\/map$/)
    const rail = page.getByRole('group', { name: 'Layers' })
    await expect(rail.getByRole('checkbox')).toHaveCount(drawn)
    for (const box of await rail.getByRole('checkbox').all()) {
      await expect(box).toBeChecked()
    }
    await expect(
      rail.getByRole('checkbox', { name: /timeseries/ }),
    ).toHaveCount(0)
    // A distribution with no places to draw is not on this tab, not even listed.
    await expect(
      page.getByText(
        'Parking stations by the Municipality of Bolzano, timeseries',
      ),
    ).toHaveCount(0)
    await expect(
      page.getByRole('region', {
        name: 'Map of the distributions of this dataset',
      }),
    ).toBeVisible()
    await first
  })

  test('a distribution the person turns off is no longer drawn, and all can be hidden', async ({
    page,
  }) => {
    await page.goto(`${parking}/map`)
    const rail = page.getByRole('group', { name: 'Layers' })
    await expect(rail.getByRole('checkbox')).toHaveCount(drawn)
    await rail.locator('label', { hasText: 'Parking facilities' }).click()
    await expect(
      rail.getByRole('checkbox', { name: /Parking facilities/ }),
    ).not.toBeChecked()
    await expect(
      rail.getByRole('checkbox', { name: /Parking stations by A22/ }),
    ).toBeChecked()
    await rail.getByRole('button', { name: 'Hide all' }).click()
    await expect(rail.getByRole('button', { name: 'Hide all' })).toBeFocused()
    await expect(
      page.getByText('Turn on a distribution to see it on the map.'),
    ).toBeVisible()
    await rail.getByRole('button', { name: 'Show all' }).click()
    await expect(
      rail.getByRole('checkbox', { name: /Parking facilities/ }),
    ).toBeChecked()
  })

  test('has show all and hide all above the list, a rail as tall as the map and no key over the map', async ({
    page,
  }) => {
    await page.goto(`${parking}/map`)
    const rail = page.getByRole('group', { name: 'Layers' })
    await expect(rail.getByRole('checkbox')).toHaveCount(drawn)
    const all = await rail
      .getByRole('button', { name: 'Show all' })
      .boundingBox()
    const first = await rail.getByRole('checkbox').first().boundingBox()
    expect(all!.y).toBeLessThan(first!.y)
    const map = page.getByRole('region', {
      name: 'Map of the distributions of this dataset',
    })
    const railBox = await rail.boundingBox()
    const mapBox = await map.boundingBox()
    expect(Math.abs(railBox!.height - mapBox!.height)).toBeLessThan(4)
    // Ten layers are more than eight, so the rail has its filter, which narrows the list only.
    const filter = rail.getByRole('searchbox', { name: 'Filter layers' })
    await filter.fill('Parking facilities')
    await expect(rail.getByRole('checkbox')).toHaveCount(1)
    await filter.fill('')
    await expect(rail.getByRole('checkbox')).toHaveCount(drawn)
  })

  test('requests the tiles of the distributions that are on, from the catalog origin', async ({
    page,
  }) => {
    const urls: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/tiles/')) urls.push(request.url())
    })
    await page.goto(`${parking}/map`)
    await expect.poll(() => urls.length).toBeGreaterThan(0)
    expect(
      urls.every((url) =>
        url.startsWith('http://catalog.localhost:8800/tiles/'),
      ),
    ).toBe(true)
  })
})

test.describe('the map of a transit distribution', () => {
  const gtfs = '/distributions/sta-public-transport.gtfs-static/map'
  const parts = (page: Page) =>
    page.getByRole('group', { name: 'Parts of the distribution on the map' })

  test('has a switch for its routes and one for its stops, both on', async ({
    page,
  }) => {
    await page.goto(gtfs)
    await expect(parts(page).getByRole('checkbox')).toHaveCount(2)
    for (const name of ['Routes', 'Stops']) {
      await expect(parts(page).getByRole('checkbox', { name })).toBeChecked()
    }
  })

  test('keeps the part that is on in the URL, and no layers when both are', async ({
    page,
  }) => {
    await page.goto(gtfs)
    await parts(page).locator('label', { hasText: 'Routes' }).click()
    await expect(page).toHaveURL(/layers=/)
    expect(new URL(page.url()).searchParams.get('layers')).toBe(
      'sta-public-transport.gtfs-static/stops',
    )
    await page.reload()
    await expect(
      parts(page).getByRole('checkbox', { name: 'Routes' }),
    ).not.toBeChecked()
    await expect(
      parts(page).getByRole('checkbox', { name: 'Stops' }),
    ).toBeChecked()
    await parts(page).locator('label', { hasText: 'Routes' }).click()
    await expect(page).not.toHaveURL(/layers=/)
  })

  test('draws the stops in the legend with the stop symbol, the routes with their letter', async ({
    page,
  }) => {
    await page.goto(gtfs)
    const swatch = (name: string) =>
      parts(page)
        .locator('li', { hasText: name })
        .locator('span[style*="--color-map-kind"]')
    await expect(swatch('Stops').locator('svg path')).toBeAttached()
    await expect(swatch('Routes').locator('svg')).toHaveCount(0)
  })

  test('asks for the routes and the stops as two layers of the same tiles', async ({
    page,
  }) => {
    const urls: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/tiles/')) urls.push(request.url())
    })
    await page.goto(`${gtfs}?map=13/46.4983/11.3548`)
    await expect.poll(() => urls.length).toBeGreaterThan(0)
    expect(
      urls.every((url) => url.includes('sta-public-transport.gtfs-static')),
    ).toBe(true)
  })
})

test.describe('the map of a dataset in German', () => {
  test.use({ locale: 'de-DE' })

  test('shows its texts in the language of the browser', async ({ page }) => {
    await page.goto(`${parking}/map`)
    await expect(page.getByRole('group', { name: 'Ebenen' })).toBeVisible()
    await expect(
      page.getByRole('region', {
        name: 'Karte der Distributionen dieses Datensatzes',
      }),
    ).toBeVisible()
  })
})

test.describe('the map of a dataset on a narrow screen', () => {
  test('opens close enough to see the data, not above the lowest zoom with tiles', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto(`${parking}/map`)
    await expect(
      page.getByRole('region', {
        name: 'Map of the distributions of this dataset',
      }),
    ).toBeVisible()
    await page.waitForTimeout(2500)
    await expect(page.getByText('Zoom in to see the data.')).toHaveCount(0)
  })
})

test.describe('the map of a distribution', () => {
  test('is a tab of a distribution with tiles, drawn from its tiles', async ({
    page,
  }) => {
    await page.goto(merano)
    const tabs = page.getByRole('navigation', {
      name: 'Distribution sections',
    })
    const tiles = tileRequests(page, 'bike-sharing.merano')
    await tabs.getByRole('link', { name: 'Map' }).click()
    await expect(page).toHaveURL(/bike-sharing\.merano\/map$/)
    await expect(
      page.getByRole('region', { name: 'Map of this distribution' }),
    ).toBeVisible()
    await expect(page.getByRole('group', { name: 'Layers' })).toHaveCount(0)
    await tiles
  })

  test('a realtime distribution has no map tab, and its map path leads to the overview', async ({
    page,
  }) => {
    await page.goto(`/distributions/${realtime}/map`)
    await expect(page).toHaveURL(/parking-stations\.bolzano\.timeseries$/)
    await expect(
      page
        .getByRole('navigation', { name: 'Distribution sections' })
        .getByRole('link', { name: 'Map' }),
    ).toHaveCount(0)
  })
})

test.describe('the schema tab', () => {
  const schema = `/distributions/${inventory}/schema`

  test.beforeEach(async ({ page }) => {
    await withWildcardField(page, inventory)
  })

  test('has no green hint, and explains the notation behind a help button', async ({
    page,
  }) => {
    await page.goto(schema)
    await expect(page.getByText(/\d+ fields · \d+ with data/)).toBeVisible()
    await expect(page.getByText('Fields with * are wildcard keys')).toHaveCount(
      0,
    )
    await expect(page.getByRole('alert')).toHaveCount(0)
    const help = page.getByRole('button', { name: 'About the field notation' })
    await help.click()
    await expect(
      page.getByText(/A field with \* is a wildcard key/),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(
      page.getByText(/A field with \* is a wildcard key/),
    ).toHaveCount(0)
    await expect(help).toBeFocused()
  })

  test('the help sits in the Field heading and stays on a narrow screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto(schema)
    const help = page.getByRole('button', { name: 'About the field notation' })
    await expect(
      page.getByRole('columnheader', { name: /Field/ }).getByRole('button', {
        name: 'About the field notation',
      }),
    ).toBeVisible()
    await help.scrollIntoViewIfNeeded()
    await help.click()
    const popover = page.getByRole('dialog', {
      name: 'About the field notation',
    })
    await expect(popover).toBeVisible()
    const box = (await popover.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(375)
  })

  test('it closes when the focus moves on', async ({ page }) => {
    await page.goto(schema)
    await page.getByRole('button', { name: 'About the field notation' }).click()
    const popover = page.getByRole('dialog', {
      name: 'About the field notation',
    })
    await expect(popover).toBeVisible()
    await page.getByLabel('Find a field').focus()
    await expect(popover).toHaveCount(0)
  })
})

test.describe('the map of a dataset on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('shows the map first and keeps the layers in a bottom sheet', async ({
    page,
  }) => {
    await page.goto(`${parking}/map`)
    const map = page.getByRole('region', {
      name: 'Map of the distributions of this dataset',
    })
    await expect(map).toBeVisible()
    await expect(page.getByRole('group', { name: 'Layers' })).toHaveCount(0)
    await expect(page.getByText(`${drawn} of ${drawn} layers on`)).toBeVisible()
    await page.getByRole('button', { name: 'Layers' }).click()
    const sheet = page.getByRole('dialog', { name: 'Layers' })
    await expect(sheet.getByRole('checkbox')).toHaveCount(drawn)
    await sheet.getByRole('button', { name: 'Hide all' }).click()
    await expect(page.getByText('Turn on a distribution')).toBeAttached()
    await sheet.getByRole('button', { name: 'Done' }).click()
    await expect(sheet).toBeHidden()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false)
  })
})
