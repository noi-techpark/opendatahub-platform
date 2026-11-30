import { expect, test, type Page } from '@playwright/test'
import { expectPicked } from './select.ts'

const parking = '/datasets/parking-stations'
// The static distributions of the dataset, which the map draws; the first is the one the specs choose.
const inventory = 'parking-stations.bolzano.static'
const facilities = 'parking-stations.sta.facilities-static'
const drawn = [
  'parking-stations.a22.static',
  'parking-stations.affluences.static',
  inventory,
  'parking-stations.gardena.static',
  'parking-stations.merano.static',
  'parking-stations.sbb.static',
  facilities,
  'parking-stations.sta.static',
  'parking-stations.swarco.static',
  'parking-stations.trento-rovereto.static',
]
const withoutFacilities = drawn.filter((id) => id !== facilities).join(',')
const inventoryTitle = 'Parking stations by the Municipality of Bolzano, static'
const facilitiesTitle = 'Parking facilities by STA, static'
const realtimeTitle = 'Parking facilities by STA, timeseries'
const bolzano = '13/46.4983/11.3548'

// The design system's checkbox is a visually hidden input under its label, so a person clicks the label.
const tick = (page: Page, name: RegExp | string) =>
  page.locator('label', { hasText: name }).click()

const searchBox = (page: Page) => page.getByPlaceholder('Search datasets')
const chips = (page: Page) =>
  page.getByRole('group', { name: 'Active filters' })
const results = (page: Page) => page.locator('p[aria-live="polite"]')

const query = (page: Page) => new URL(page.url()).searchParams

test.describe('the search keeps its state in the URL', () => {
  const link = '/?q=parking&category=mobility&sort=modified&utm_source=mail'

  test('opens a link and shows its state, as a person would have left it', async ({
    page,
  }) => {
    await page.goto(link)
    await expect(searchBox(page)).toHaveValue('parking')
    await expect(chips(page)).toContainText('Mobility')
    await expect(
      page.locator('label', { hasText: 'Mobility' }).locator('input'),
    ).toBeChecked()
    await expectPicked(page.getByLabel('Sort by'), 'modified')
    await expect(results(page)).toBeVisible()
  })

  test('a change shows in the URL with the other parameters kept, and a reload shows the same view', async ({
    page,
  }) => {
    await page.goto(link)
    await expect(results(page)).toBeVisible()
    await tick(page, 'Open Data Hub time series')
    await expect(page).toHaveURL(/standard=opendatahub-timeseries/)
    expect(query(page).get('utm_source')).toBe('mail')
    expect(query(page).get('q')).toBe('parking')
    const url = page.url()

    await page.reload()
    expect(page.url()).toBe(url)
    await expect(searchBox(page)).toHaveValue('parking')
    await expect(chips(page)).toContainText('Mobility')
    await expect(chips(page)).toContainText('Open Data Hub time series')
    await expect(
      page
        .locator('label', { hasText: 'Open Data Hub time series' })
        .locator('input'),
    ).toBeChecked()
  })

  test('Back undoes a facet, a sort, a submitted search and a page, one step each', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(results(page)).toBeVisible()

    await searchBox(page).fill('parking')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\?q=parking$/)

    await tick(page, 'Mobility')
    await expect(page).toHaveURL(/category=mobility/)

    await tick(page, 'Open Data Hub time series')
    await expect(page).toHaveURL(/standard=opendatahub-timeseries/)

    await page.goBack()
    await expect(page).not.toHaveURL(/standard=/)
    await expect(page).toHaveURL(/category=mobility/)
    await expect(chips(page)).toContainText('Mobility')
    await expect(chips(page)).not.toContainText('Open Data Hub time series')

    await page.goBack()
    await expect(page).toHaveURL(/\?q=parking$/)
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toHaveCount(0)

    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(searchBox(page)).toHaveValue('')

    await page.goForward()
    await page.goForward()
    await expect(page).toHaveURL(/category=mobility/)
    await expect(chips(page)).toContainText('Mobility')
  })

  test('a page is an entry of its own and starts again when the search changes', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Pages of results', exact: true })
      .getByRole('button', { name: 'Next page' })
      .click()
    await expect(page).toHaveURL(/page=2/)
    await tick(page, 'Mobility')
    await expect(page).toHaveURL(/category=mobility/)
    await expect(page).not.toHaveURL(/page=/)
    await page.goBack()
    await expect(page).toHaveURL(/page=2/)
    await expect(page).not.toHaveURL(/category=/)
    await page.goBack()
    await expect(page).not.toHaveURL(/page=/)
  })

  test('a default is not written: taking the filters off leaves a bare URL', async ({
    page,
  }) => {
    await page.goto('/')
    await tick(page, 'Mobility')
    await expect(page).toHaveURL(/category=mobility/)
    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).toHaveURL('/')
  })

  test('drops what is invalid without rewriting the link, and keeps what it does not know', async ({
    page,
  }) => {
    await page.goto('/?page=0&sort=nonsense&category=weather&ref=a')
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await expect(chips(page)).toHaveCount(0)
    expect(page.url()).toContain('page=0&sort=nonsense&category=weather&ref=a')
    await tick(page, 'Mobility')
    await expect(page).toHaveURL(/category=mobility/)
    expect(query(page).get('ref')).toBe('a')
  })

  test('takes an area as WKT, the catalog’s own parameter, and opens it again', async ({
    page,
  }) => {
    await page.goto(
      `/?shape=${encodeURIComponent('POLYGON ((11.2 46.4, 11.6 46.4, 11.6 46.6, 11.2 46.6, 11.2 46.4))')}`,
    )
    await expect(chips(page)).toContainText('Area: 11.20, 46.40, 11.60, 46.60')
    await expect(results(page)).toBeVisible()
    await page.reload()
    await expect(chips(page)).toContainText('Area: 11.20, 46.40, 11.60, 46.60')
  })

  test('takes a box and a time range of the catalog’s names', async ({
    page,
  }) => {
    await page.goto('/?bbox=11.2,46.4,11.6,46.6&from=2019&to=2021-06')
    await expect(chips(page)).toContainText(
      'Bounding box: 11.20, 46.40, 11.60, 46.60',
    )
    await expect(chips(page)).toContainText('Time coverage: 2019 – 2021-06')
    await expect(results(page)).toBeVisible()
  })
})

test.describe('a dataset keeps its tab and its filter in the URL', () => {
  const tableRow = (page: Page, name: string) =>
    page.getByRole('link', { name, exact: true })

  test('opens the data type of the link, changes it, and Back restores it', async ({
    page,
  }) => {
    await page.goto(`${parking}?nature=realtime#distributions`)
    await expect(tableRow(page, realtimeTitle).first()).toBeVisible()
    await expect(tableRow(page, facilitiesTitle)).toHaveCount(0)

    await page
      .getByRole('button', { name: 'Remove filter: Type: Realtime' })
      .click()
    await expect(page).toHaveURL(/\/datasets\/parking-stations#distributions$/)
    await expect(tableRow(page, facilitiesTitle).first()).toBeVisible()

    await page.goBack()
    await expect(page).toHaveURL(/nature=realtime#distributions$/)
    await expect(tableRow(page, facilitiesTitle)).toHaveCount(0)

    await page.reload()
    await expect(tableRow(page, realtimeTitle).first()).toBeVisible()
    await expect(tableRow(page, facilitiesTitle)).toHaveCount(0)
  })

  test('the tab is the path: Back leaves the map for the overview with its filter', async ({
    page,
  }) => {
    await page.goto(`${parking}?nature=static`)
    await page
      .getByRole('navigation', { name: 'Dataset sections' })
      .getByRole('link', { name: 'Map' })
      .click()
    await expect(page).toHaveURL(/\/datasets\/parking-stations\/map$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/datasets\/parking-stations\?nature=static$/)
    await expect(tableRow(page, realtimeTitle)).toHaveCount(0)
  })
})

test.describe('a distribution keeps its tab and its filter in the URL', () => {
  const overview = `/distributions/${inventory}`

  test('the schema filter is written after a pause, replaces the entry and opens again', async ({
    page,
  }) => {
    await page.goto(overview)
    await page
      .getByRole('navigation', { name: 'Distribution sections' })
      .getByRole('link', { name: 'Schema' })
      .click()
    await expect(page).toHaveURL(/\/schema$/)
    await page.getByLabel('Search fields').fill('pname')
    await expect(page).toHaveURL(/\/schema\?q=pname$/)
    await expect(page.getByRole('cell', { name: 'pname' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'scode' })).toHaveCount(0)

    await page.reload()
    await expect(page.getByLabel('Search fields')).toHaveValue('pname')
    await expect(page.getByRole('cell', { name: 'scode' })).toHaveCount(0)

    await page.goBack()
    await expect(page).toHaveURL(
      new RegExp(`/distributions/${inventory.replaceAll('.', '\\.')}$`),
    )
  })

  test('opens the schema filter of a link', async ({ page }) => {
    await page.goto(`${overview}/schema?q=scode`)
    await expect(page.getByLabel('Search fields')).toHaveValue('scode')
    await expect(page.getByRole('cell', { name: 'scode' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'pname' })).toHaveCount(0)
  })
})

test.describe('the map of a dataset keeps its layers, its view and its record in the URL', () => {
  const rail = (page: Page) =>
    page.getByRole('group', { name: 'Distributions on the map' })
  const layerBox = (page: Page, name: RegExp | string) =>
    rail(page).getByRole('checkbox', { name })

  test('opens the layers of the link and writes a change, all on being no parameter', async ({
    page,
  }) => {
    await page.goto(`${parking}/map?layers=${withoutFacilities}&map=${bolzano}`)
    await expect(rail(page).getByRole('checkbox')).toHaveCount(drawn.length)
    await expect(layerBox(page, inventoryTitle)).toBeChecked()
    await expect(layerBox(page, facilitiesTitle)).not.toBeChecked()

    await rail(page).locator('label', { hasText: facilitiesTitle }).click()
    await expect(page).not.toHaveURL(/layers=/)
    expect(query(page).get('map')).toBe(bolzano)

    await rail(page).getByRole('button', { name: 'Hide all' }).click()
    await expect(page).toHaveURL(/layers=(&|$)/)
    await expect(
      page.getByText('Turn on a distribution to see it on the map.'),
    ).toBeVisible()

    await page.reload()
    await expect(
      rail(page).getByRole('checkbox', { checked: true }),
    ).toHaveCount(0)
    await expect(
      page.getByText('Turn on a distribution to see it on the map.'),
    ).toBeVisible()
  })

  const openMapTab = async (page: Page) => {
    await page.setViewportSize({ width: 1280, height: 1400 })
    await page.goto(parking)
    await page
      .getByRole('navigation', { name: 'Dataset sections' })
      .getByRole('link', { name: 'Map' })
      .click()
    await expect(page).toHaveURL(/\/map$/)
    const frame = page.getByRole('region', {
      name: 'Map of the distributions of this dataset',
    })
    await expect(frame.locator('canvas')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Places \(/ })).toBeVisible()
    // The map reports its first view after a short calm, and that view is not written.
    await page.waitForTimeout(1500)
    return frame
  }

  test('a pan writes the view without an entry of its own, and a reload reopens on it', async ({
    page,
  }) => {
    const frame = await openMapTab(page)
    expect(query(page).has('map')).toBe(false)

    const box = (await frame.boundingBox())!
    // The notes of the layers that need a closer zoom cover the top of the map; the drag starts below them.
    await page.mouse.move(box.x + 150, box.y + 600)
    await page.mouse.down()
    await page.mouse.move(box.x + 50, box.y + 550, { steps: 6 })
    await page.mouse.up()
    await expect(page).toHaveURL(/map=\d+(\.\d+)?\/[\d.]+\/[\d.]+/)
    const panned = query(page).get('map')

    await page.reload()
    await expect(frame.locator('canvas')).toBeVisible()
    await page.waitForTimeout(2000)
    expect(query(page).get('map')).toBe(panned)

    await page.goBack()
    await expect(page).toHaveURL(/\/datasets\/parking-stations$/)
  })

  test('switching a layer on a bare URL writes the layers and no view', async ({
    page,
  }) => {
    await openMapTab(page)
    await page
      .getByRole('group', { name: 'Distributions on the map' })
      .locator('label', { hasText: facilitiesTitle })
      .click()
    await expect(page).toHaveURL(/layers=/)
    expect(query(page).get('layers')!.split(',').sort()).toEqual(
      withoutFacilities.split(',').sort(),
    )
    await page.waitForTimeout(1500)
    expect(query(page).has('map')).toBe(false)
  })

  test('chooses a place, reloads on it, and Back returns to the view before', async ({
    page,
  }) => {
    await page.goto(`${parking}/map?layers=${inventory}&map=${bolzano}`)
    await page.getByRole('button', { name: /^Places \(/ }).click()
    const place = page.locator('button[aria-pressed="false"]').first()
    await expect(place).toBeVisible()
    const name = (await place.innerText()).split('\n')[0]!.trim()
    await place.click()
    await expect(page).toHaveURL(
      new RegExp(`sel=${inventory.replace('.', '\\.')}:`),
    )
    expect(query(page).get('layers')).toBe(inventory)
    const heading = page.getByRole('heading', { name, exact: true })
    await expect(heading).toBeVisible()
    const chosen = page.url()
    const selected = page.getByRole('option', { name, selected: true })

    await page.reload()
    expect(page.url()).toBe(chosen)
    await expect(selected).toBeAttached()
    await expect(heading).toBeVisible()

    await page.goBack()
    await expect(page).not.toHaveURL(/sel=/)
    await expect(selected).toHaveCount(0)
    await expect(heading).toHaveCount(0)
    await page.waitForTimeout(1500)
    expect(query(page).get('map')).toBe(bolzano)

    await page.goForward()
    await expect(page).toHaveURL(/sel=/)
    await expect(selected).toBeAttached()
    await expect(heading).toBeVisible()
  })

  test('reopens a record whose distribution answers late, with its card', async ({
    page,
  }) => {
    await page.goto(`${parking}/map?layers=${inventory}&map=${bolzano}`)
    await page.getByRole('button', { name: /^Places \(/ }).click()
    const place = page.locator('button[aria-pressed="false"]').first()
    const name = (await place.innerText()).split('\n')[0]!.trim()
    await place.click()
    await expect(page).toHaveURL(/sel=/)

    await page.route(`**/v1/distributions/${inventory}`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    await page.reload()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  })

  test('a record that is not found is not written back into history, so Back leaves the page', async ({
    page,
  }) => {
    await page.goto(parking)
    await page.goto(
      `/distributions/${inventory}/map?map=${bolzano}&sel=${inventory}:nope`,
    )
    await expect(
      page.getByRole('region', { name: 'Map of this distribution' }),
    ).toBeVisible()
    await page.waitForTimeout(3000)
    await page.goBack()
    await expect(page).toHaveURL(/\/datasets\/parking-stations$/)
  })

  test('Back restores the view of the entry before a record was chosen', async ({
    page,
  }) => {
    await page.goto(`${parking}/map?map=${bolzano}`)
    await page.getByRole('button', { name: /^Places \(/ }).click()
    await page.locator('button[aria-pressed="false"]').first().click()
    await expect(page).toHaveURL(/sel=/)
    await page.waitForTimeout(1500)
    await page.goBack()
    await page.waitForTimeout(2000)
    expect(page.url()).not.toContain('sel=')
    expect(query(page).get('map')).toBe(bolzano)
  })
})

test.describe('the map of a distribution keeps its view and its record in the URL', () => {
  test('opens the view of the link and chooses a place', async ({ page }) => {
    await page.goto(`/distributions/${inventory}/map?map=${bolzano}`)
    await expect(
      page.getByRole('region', { name: 'Map of this distribution' }),
    ).toBeVisible()
    await page.getByRole('button', { name: /^Places \(/ }).click()
    const place = page.locator('button[aria-pressed="false"]').first()
    const name = (await place.innerText()).split('\n')[0]!.trim()
    await place.click()
    await expect(page).toHaveURL(
      new RegExp(`sel=${inventory.replace('.', '\\.')}:`),
    )
    await page.reload()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await page.goBack()
    await expect(page).not.toHaveURL(/sel=/)
  })
})
