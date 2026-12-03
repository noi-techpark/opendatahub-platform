import { expect, test, type Page } from '@playwright/test'
import { pick } from './select.ts'

// The line that counts the results.
const results = (page: Page) => page.locator('p[aria-live="polite"]')

// The design system's checkbox is a visually hidden input under its label, so a person clicks the label.
const tick = (page: Page, name: RegExp | string) =>
  page.locator('label', { hasText: name }).click()

// The two paginations of the results, named apart.
const pagesTop = (page: Page) =>
  page.getByRole('navigation', { name: 'Pages of results, top' })
const pagesBottom = (page: Page) =>
  page.getByRole('navigation', { name: 'Pages of results', exact: true })

const dottedId = 'parking-stations.bolzano.static'
const dottedTitle = 'Parking stations by the Municipality of Bolzano, static'
// A static distribution on the first page of the table of its dataset, which is sorted by title.
const listedTitle = 'Parking facilities by STA, static'

test.describe('discovery on the local ecosystem', () => {
  test('the root is the search: a typed text goes into the address and narrows the results', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(results(page)).toBeVisible()
    await page.getByPlaceholder('Search datasets').fill('parking')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/\?q=parking/)
    await expect(
      page.getByRole('link', { name: 'Parking stations' }),
    ).toBeVisible()
  })

  test('the search box has a clear button: it empties the box, drops q from the address and keeps the focus', async ({
    page,
  }) => {
    await page.goto('/?q=parking')
    const box = page.getByPlaceholder('Search datasets')
    await expect(box).toHaveValue('parking')
    await page.getByRole('button', { name: 'Clear the search' }).click()
    await expect(box).toHaveValue('')
    await expect(box).toBeFocused()
    await expect(page).not.toHaveURL(/q=/)
    await expect(
      page.getByRole('button', { name: 'Clear the search' }),
    ).toHaveCount(0)

    await box.fill('bike')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/q=bike/)
    await page.keyboard.press('Escape')
    await expect(box).toHaveValue('')
    await expect(page).not.toHaveURL(/q=/)
  })

  test('a card tags access only where it needs care, and the types are short chips', async ({
    page,
  }) => {
    await page.goto('/?q=parking')
    const card = page.locator('article', {
      has: page.getByRole('link', { name: 'Parking stations', exact: true }),
    })
    await expect(card).toContainText('Partly on request')
    await expect(
      card.locator('ul li').filter({ hasText: 'Time series' }),
    ).toBeVisible()
    await expect(card).not.toContainText(
      /Core|Production|Open Data Hub time series/,
    )
    const open = page
      .locator('article')
      .filter({ hasNotText: 'request' })
      .first()
    await expect(open).not.toContainText(/\bOpen\b/)
  })

  test('tags with and without an icon have the same height and top in a row', async ({
    page,
  }) => {
    await page.goto('/?q=parking')
    const card = page.locator('article', {
      has: page.getByRole('link', { name: 'Parking stations', exact: true }),
    })
    const boxes = await card
      .locator('ul')
      .first()
      .locator('li > span')
      .evaluateAll((tags) =>
        tags.map((tag) => {
          const box = tag.getBoundingClientRect()
          return {
            top: Math.round(box.top * 10) / 10,
            height: Math.round(box.height * 10) / 10,
            icon: tag.querySelector('svg') !== null,
          }
        }),
      )
    expect(boxes.some((tag) => tag.icon)).toBe(true)
    expect(boxes.length).toBeGreaterThan(1)
    for (const tag of boxes) {
      expect(tag.height).toBe(boxes[0]!.height)
      expect(tag.top).toBe(boxes[0]!.top)
    }
  })

  test('has no search page of its own at /datasets', async ({ page }) => {
    await page.goto('/datasets')
    await expect(
      page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible()
  })

  test('the search ends with the site footer', async ({ page }) => {
    await page.goto('/')
    await expect(
      page.locator('footer').getByRole('link', { name: 'API docs' }),
    ).toBeVisible()
  })

  test('search narrows by category, sorts and clears its filters', async ({
    page,
  }) => {
    await page.goto('/?category=mobility')
    await expect(results(page)).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Parking stations' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Accommodation' })).toHaveCount(
      0,
    )
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toContainText('Mobility')

    await pick(page.getByLabel('Sort by'), 'modified')
    await expect(page).toHaveURL(/sort=modified/)

    await tick(page, 'Time series')
    await expect(page).toHaveURL(/standard=opendatahub-timeseries/)
    await expect(page.getByRole('link', { name: 'Air quality' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/category=|standard=/)
    await expect(page).toHaveURL(/sort=modified/)
  })

  test('sorting by name lists the datasets alphabetically', async ({
    page,
  }) => {
    await page.goto('/?sort=title')
    await expect(page.locator('article h3').first()).toBeVisible()
    const titles = await page.locator('article h3').allInnerTexts()
    expect(titles.length).toBeGreaterThan(5)
    const sorted = [...titles].sort((a, b) =>
      a.localeCompare(b, 'en', { sensitivity: 'base' }),
    )
    expect(titles).toEqual(sorted)
  })

  test('the lifecycle and data type filters reach the API', async ({
    page,
  }) => {
    await page.goto('/')
    const request = page.waitForRequest(
      (r) =>
        r.url().includes('/v1/datasets') && r.url().includes('lifecycle=beta'),
    )
    await tick(page, 'Beta')
    await request
    await expect(page.getByText('No dataset matches')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(results(page)).toBeVisible()
  })

  test('paginates through the results, from the bottom or the top', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await pagesBottom(page).getByRole('button', { name: 'Next page' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByText(/Showing 21–\d+ of \d+/)).toBeVisible()
    await expect(results(page)).toBeFocused()
    await pagesTop(page).getByRole('button', { name: 'Previous page' }).click()
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await expect(page).not.toHaveURL(/page=/)
  })

  test('states the total and the page count, and back returns to the page before', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(results(page)).toContainText(
      /\d+ (of \d+ )?datasets · Page 1 of \d+/,
    )
    await pagesBottom(page).getByRole('button', { name: 'Next page' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(results(page)).toContainText(/Page 2 of \d+/)
    await page.goBack()
    await expect(page).not.toHaveURL(/page=/)
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await page.goForward()
    await expect(page).toHaveURL(/page=2/)
  })

  test('the top pagination sits above the first result', async ({ page }) => {
    await page.goto('/')
    await expect(pagesTop(page)).toBeVisible()
    const top = await pagesTop(page).boundingBox()
    const first = await page.locator('article').first().boundingBox()
    expect(top!.y).toBeLessThan(first!.y)
    await expect(
      pagesTop(page).getByRole('button', { name: 'Page 2' }),
    ).toBeVisible()
  })

  test('the geospatial filter works with a typed area, without a pointer', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Filter by area' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('West').fill('11.2')
    await dialog.getByLabel('South').fill('46.4')
    await dialog.getByLabel('East').fill('11.6')
    await dialog.getByLabel('North').fill('46.6')
    await dialog.getByRole('button', { name: 'Set area', exact: true }).click()
    await dialog
      .getByRole('button', { name: 'Show datasets in this area', exact: true })
      .click()
    await expect(dialog).toBeHidden()
    await expect(page).toHaveURL(/shape=POLYGON/)
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toContainText('Area: 11.20, 46.40, 11.60, 46.60')
    await expect(results(page)).toBeVisible()
    await page.getByRole('button', { name: /Remove filter: Area/ }).click()
    await expect(page).not.toHaveURL(/shape=/)
  })

  test('opens a deep link to a later page, and the back button returns to the first', async ({
    page,
  }) => {
    await page.goto('/?page=2')
    await expect(page.getByText(/Showing 21–\d+ of \d+/)).toBeVisible()
    await pagesBottom(page)
      .getByRole('button', { name: 'Previous page' })
      .click()
    await expect(page.getByText(/Showing 1–20 of \d+/)).toBeVisible()
    await expect(page).not.toHaveURL(/page=/)
  })

  test('a page beyond the last is replaced by the last one', async ({
    page,
  }) => {
    await page.goto('/?page=400')
    // The last page ends at the total.
    await expect(page.getByText(/Showing \d+–(\d+) of \1\b/)).toBeVisible()
    await expect(page).toHaveURL(/page=\d+/)
    await expect(page).not.toHaveURL(/page=400/)
  })

  test('refuses a time coverage that ends before it starts', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByLabel('From (year, year-month or date)').fill('2022')
    await page.getByLabel('To (year, year-month or date)').fill('2019')
    await page.getByLabel('To (year, year-month or date)').blur()
    await expect(
      page.getByText('The first date must not be after the last.'),
    ).toBeVisible()
    await expect(page).not.toHaveURL(/to=2019/)
  })

  test('the geospatial yes and no switch filters by extent', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Yes', exact: true }).click()
    await expect(page).toHaveURL(/geospatial=true/)
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toContainText('Geospatial: Yes')
  })

  test('a dataset page lists its distributions, services and coverage', async ({
    page,
  }) => {
    await page.goto('/datasets/parking-stations')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Parking stations' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Distributions' }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: listedTitle }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /Data services/ }),
    ).toBeVisible()
    await expect(page.getByText('Geographic coverage')).toBeVisible()
    await expect(
      page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('listitem'),
    ).toHaveText([/^Datasets/, 'Parking stations'])

    await page.getByRole('button', { name: /^Filters/ }).click()
    await page.getByRole('button', { name: /^Realtime/ }).click()
    await expect(page.getByRole('link', { name: listedTitle })).toHaveCount(0)
  })

  test('a distribution lists its timeseries with the address the catalog gives, and its dataset does not', async ({
    page,
  }) => {
    await page.goto('/distributions/parking-stations.bolzano.timeseries')
    const section = page.getByRole('region', { name: /^Timeseries/ })
    await expect(section).toBeVisible()
    const open = section.getByRole('link', { name: /^Open / }).first()
    await expect(open).toHaveAttribute(
      'href',
      /\/v2\/flat\/ParkingStation\/[^*/]+\/latest/,
    )
    await expect(
      section.getByRole('button', { name: /^Copy URL of / }).first(),
    ).toBeVisible()
    await page.goto('/datasets/parking-stations')
    await expect(
      page.getByRole('heading', { name: 'Parking stations' }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: /^Timeseries/ }),
    ).toHaveCount(0)
  })

  test('the dataset header has nothing between the breadcrumb and the title, and no Updated or distributions line', async ({
    page,
  }) => {
    await page.goto('/datasets/parking-stations')
    const header = page.locator('main header').first()
    await expect(header.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(header).not.toContainText('Mobility')
    await expect(header).not.toContainText('Updated')
    await expect(header).not.toContainText('See the table')
    const card = page.locator('aside').first()
    await expect(card).toContainText('Mobility')
    await expect(card.getByText('Partly on request')).toBeVisible()
  })

  test('the other distributions of a dataset scroll inside a card beside the content, and stack under it on a phone', async ({
    page,
  }) => {
    await page.goto('/distributions/parking-stations.a22.timeseries')
    const region = page.getByRole('region', {
      name: 'Other distributions of this dataset',
    })
    await expect(region).toBeVisible()
    const scrolls = () =>
      region.evaluate(
        (element) => element.scrollHeight > element.clientHeight + 1,
      )
    expect(await scrolls()).toBe(true)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      page.getByRole('region', { name: 'Other distributions of this dataset' }),
    ).toHaveCount(0)
  })

  test('an unknown dataset says so', async ({ page }) => {
    await page.goto('/datasets/no-such-dataset')
    await expect(page.getByText('Dataset not found')).toBeVisible()
  })

  test('a distribution with a dotted id opens by deep link, with its tabs', async ({
    page,
  }) => {
    await page.goto(`/distributions/${dottedId}`)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: dottedTitle,
      }),
    ).toBeVisible()
    await expect(
      page.getByText(/Reachable|Not checked yet|Unreachable/),
    ).toBeVisible()
    await expect(page.getByText('Updated', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Summary' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(
      page.getByRole('link', { name: 'Sample', exact: true }),
    ).toHaveCount(0)

    await page
      .getByRole('navigation', { name: 'Distribution sections' })
      .getByRole('link', { name: 'Schema' })
      .click()
    await expect(page).toHaveURL(new RegExp(`${dottedId}/schema$`))
    await expect(page.getByRole('heading', { name: 'Schema' })).toBeVisible()
    await page.getByLabel('Find a field').fill('code')
    await expect(page.getByRole('cell', { name: /code/ }).first()).toBeVisible()
    await page.getByLabel('Find a field').fill('zzzz-no-field')
    await expect(page.getByText(/No field matches/)).toBeVisible()
  })

  test('moving between the tabs of a distribution never loads the document again', async ({
    page,
  }) => {
    const id = 'parking-stations.bolzano.static'
    await page.goto(`/distributions/${id}`)
    const tabs = page.getByRole('navigation', {
      name: 'Distribution sections',
    })
    await expect(tabs.getByRole('link', { name: 'Overview' })).toBeVisible()
    await page.evaluate(() => {
      ;(window as { __loaded?: boolean }).__loaded = true
    })

    for (const [name, path] of [
      ['API & download', 'get-data'],
      ['Map', 'map'],
      ['Overview', ''],
    ] as const) {
      await tabs.getByRole('link', { name }).click()
      await expect(page).toHaveURL(new RegExp(`${id}${path && `/${path}`}$`))
      await expect(tabs.getByRole('link', { name })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }

    expect(
      await page.evaluate(() => (window as { __loaded?: boolean }).__loaded),
    ).toBe(true)
    expect(
      await page.evaluate(
        () => performance.getEntriesByType('navigation').length,
      ),
    ).toBe(1)
  })

  test('the sample reads the live feed from the browser', async ({ page }) => {
    const id = 'sta-public-transport.gtfs-rt-vehicle-positions-json'
    await page.route('https://gtfs.api.opendatahub.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          header: { gtfs_realtime_version: '2.0' },
          entity: [{ id: 'bus-1' }, { id: 'bus-2' }],
        }),
      }),
    )
    await page.goto(`/distributions/${id}/sample`)
    await expect(page.getByRole('heading', { name: 'Sample' })).toBeVisible()
    await expect(page.getByText('"id": "bus-1"')).toBeVisible()
    await expect(page.getByTestId('live-updated')).toBeVisible()
  })

  test('the sample of a content distribution reads three records only when the tab is opened', async ({
    page,
  }) => {
    const requested: string[] = []
    await page.route('https://tourism.api.opendatahub.com/**', (route) => {
      requested.push(route.request().url())
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          TotalResults: 40,
          Items: [{ Id: 'hotel-1' }, { Id: 'hotel-2' }, { Id: 'hotel-3' }],
        }),
      })
    })
    await page.goto('/distributions/accommodation.lts')
    await expect(
      page.getByRole('heading', { name: 'Accommodations by LTS', level: 1 }),
    ).toBeVisible()
    expect(requested).toHaveLength(0)
    await page
      .getByRole('navigation', { name: 'Distribution sections' })
      .getByRole('link', { name: 'Sample' })
      .click()
    await expect(page.getByText('"Id": "hotel-1"')).toBeVisible()
    await expect(page.getByText('Records shown: 3 of 40')).toBeVisible()
    expect(requested).toHaveLength(1)
    expect(requested[0]).toContain('pagesize=3')
    await expect(
      page.getByRole('button', { name: 'Copy the sample' }),
    ).toBeVisible()
  })

  test('a tab that does not apply falls back to the overview', async ({
    page,
  }) => {
    await page.goto(`/distributions/${dottedId}/sample`)
    await expect(page).toHaveURL(new RegExp(`${dottedId}$`))
  })

  test('an archive distribution is not an archived one: nature and lifecycle differ', async ({
    page,
  }) => {
    await page.goto('/?nature=archive')
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toContainText('Archive')
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).not.toContainText('Archived')
  })

  test('the language switch translates the page and the catalog texts', async ({
    page,
  }) => {
    await page.goto('/')
    await pick(page.getByLabel('Language'), 'de')
    await expect(page.getByRole('heading', { name: 'Kategorie' })).toBeVisible()
    await expect(page.getByText(/\d+ Datensätze/)).toBeVisible()
    await pick(page.getByLabel('Sprache'), 'en')
    await expect(page.getByRole('heading', { name: 'Category' })).toBeVisible()
  })

  test('is anonymous: no sign-in is asked, the shell offers one', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Register' })).toBeVisible()
    await expect(page).toHaveURL('/')
  })
})
