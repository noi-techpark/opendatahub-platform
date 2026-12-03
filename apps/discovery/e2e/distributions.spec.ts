import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'

// The catalog of the local ecosystem does not list providers with its distributions yet, so the page
// is opened over a dataset the specs answer themselves.
const bolzano = {
  provider: { id: 'municipality-of-bolzano', name: 'Municipality of Bolzano' },
  technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
  license: 'CC0-1.0',
  closed: false,
}
const sasa = { provider: { name: 'SASA' }, license: 'CC-BY-4.0', closed: false }
const operator = {
  provider: { name: 'Private operator' },
  technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
  closed: true,
  accessRequest: 'https://ask.example/operator',
}

const dataset = {
  id: 'transport',
  detail: {
    en: { title: 'Public transport', description: 'Timetables and positions.' },
  },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access: 'partly',
  dataServices: [],
}

function distribution(index: number) {
  const providers = [[bolzano], [sasa], [sasa, bolzano], [operator]][index % 4]
  const id = `d${String(index).padStart(2, '0')}`
  return {
    id: `transport.${id}`,
    datasetId: 'transport',
    title: { en: `Timetable ${id}` },
    standard: { name: index % 3 === 0 ? 'siri' : 'gtfs' },
    mediaType: index % 3 === 0 ? 'application/xml' : 'application/zip',
    nature: index % 3 === 0 ? 'realtime' : 'static',
    lifecycle: 'supported',
    closed: providers!.some((provider) => provider.closed),
    accessURL: 'https://api.example/',
    health: index % 5 === 0 ? 'unreachable' : 'reachable',
    modified: `2026-11-${String(1 + (index % 25)).padStart(2, '0')}T08:00:00Z`,
    providers,
  }
}

const distributions = Array.from({ length: 25 }, (_, index) =>
  distribution(index),
)

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
}

async function stubCatalog(page: Page) {
  await page.route(/\/v1\/distributions\/transport\.d\d+$/, (route) => {
    const id = route.request().url().split('/').pop()
    const found = distributions.find((item) => item.id === id)!
    return route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : route.fulfill({
          json: {
            ...found,
            detail: found.title,
            hasLanguage: ['en'],
            enhancement: { facts: [] },
          },
          headers: cors,
        })
  })
  await page.route(/\/v1\/datasets\/transport$/, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : route.fulfill({
          json: { ...dataset, distributions },
          headers: cors,
        }),
  )
}

const rows = (page: Page) => page.locator('tbody tr')
const tick = (page: Page, name: RegExp | string) =>
  page.locator('label', { hasText: name }).click()
const pager = (page: Page) =>
  page.getByRole('navigation', { name: 'Pages of distributions' })

test.describe('the distributions of a dataset', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('lists each provider and license, ten to a page', async ({ page }) => {
    await page.goto('/datasets/transport')
    await expect(rows(page)).toHaveCount(10)
    const first = rows(page).first()
    await expect(first).toContainText('Municipality of Bolzano')
    await expect(first).toContainText('via NOI Techpark')
    await expect(first).toContainText('CC0-1.0')
    await expect(rows(page).nth(3)).toContainText('Given with access')
    await expect(pager(page)).toContainText('1–10 of 25')
  })

  test('filters by provider and by license, in the URL', async ({ page }) => {
    await page.goto('/datasets/transport')
    await page.getByRole('button', { name: /^Filters/ }).click()
    await tick(page, /^SASA/)
    await expect(page).toHaveURL(/provider=SASA/)
    await expect(page.getByText('12 of 25 distributions match')).toBeVisible()
    await expect(
      page.getByRole('group', { name: 'Filtered by' }),
    ).toContainText('Provider: SASA')

    await page.getByRole('button', { name: /^CC-BY-4\.0/ }).click()
    await expect(page).toHaveURL(/license=CC-BY-4\.0/)
    await expect(rows(page)).toHaveCount(10)
    for (const text of await rows(page).allTextContents()) {
      expect(text).toContain('SASA')
      expect(text).toContain('CC-BY-4.0')
    }

    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).not.toHaveURL(/provider=/)
    await expect(rows(page)).toHaveCount(10)
    await expect(pager(page)).toContainText('1–10 of 25')
  })

  test('a provider and a license match one provider, not two', async ({
    page,
  }) => {
    await page.goto('/datasets/transport?provider=SASA')
    await page.getByRole('button', { name: /^Filters/ }).click()
    await expect(page.getByRole('button', { name: /^CC0-1\.0/ })).toBeDisabled()

    await page.goto('/datasets/transport?provider=SASA&license=CC0-1.0')
    await expect(
      page.getByText('No distribution matches these filters.'),
    ).toBeVisible()
  })

  test('changes page from the pager above and the one below, and Back returns', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await pager(page).getByRole('button', { name: 'Page 2' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(rows(page).first()).toContainText('Timetable d10')
    await expect(pager(page)).toContainText('11–20 of 25')

    await pager(page).getByRole('button', { name: 'Page 3' }).click()
    await expect(page).toHaveURL(/page=3/)
    await expect(rows(page)).toHaveCount(5)
    await expect(pager(page)).toContainText('21–25 of 25')

    await page.goBack()
    await expect(page).toHaveURL(/page=2/)
    await expect(rows(page).first()).toContainText('Timetable d10')
  })

  test('a filter starts again at the first page', async ({ page }) => {
    await page.goto('/datasets/transport?page=3')
    await page.getByRole('button', { name: /^Filters/ }).click()
    await page.getByRole('button', { name: /^Realtime/ }).click()
    await expect(page).not.toHaveURL(/page=/)
    await expect(page).toHaveURL(/nature=realtime/)
    await expect(pager(page)).toContainText('1–9 of 9')
  })

  test('says when nothing matches and clears from there', async ({ page }) => {
    await page.goto('/datasets/transport?q=zeppelin')
    await expect(
      page.getByText('No distribution matches these filters.'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(rows(page)).toHaveCount(10)
    await expect(page).not.toHaveURL(/q=/)
  })

  test('the search takes the text into the URL', async ({ page }) => {
    await page.goto('/datasets/transport')
    await page.getByLabel('Search distributions').fill('private operator')
    await expect(page).toHaveURL(/q=private\+operator|q=private%20operator/)
    await expect(rows(page)).toHaveCount(6)
  })

  test('passes an accessibility scan, with the filters open', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await expect(rows(page)).toHaveCount(10)
    await scan(page, 'distributions')
    await page.getByRole('button', { name: /^Filters/ }).click()
    await expect(page.getByText('Find a provider').first()).toBeAttached()
    await scan(page, 'distributions-filters')
  })
})

test.describe('access in the table of a dataset that is partly on request', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  const closedRows = (page: Page) =>
    rows(page).filter({ hasText: 'On request' })

  test('marks the rows on request and says nothing on the open ones but Open', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await expect(page.locator('thead')).toContainText('Access')
    await expect(closedRows(page)).toHaveCount(2)
    await expect(rows(page).first()).toContainText('Open')
    await expect(closedRows(page).first()).toContainText('Given with access')
  })

  test('the toolbar is search and Filters only; sort, page size and the access choice are elsewhere, and a request row has no colour of its own', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await expect(page.locator('p.font-semibold[role="status"]')).toHaveCount(0)
    await expect(page.getByLabel('Sort distributions')).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Access' })).toHaveCount(0)
    await expect(
      page.getByRole('navigation', { name: 'Pages of distributions' }),
    ).toHaveCount(1)
    await expect(page.getByLabel('Distributions per page')).toBeVisible()
    const tint = (row: ReturnType<typeof rows>) =>
      row.evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(await tint(closedRows(page).first())).toBe(
      await tint(rows(page).first()),
    )
    await page.getByRole('button', { name: /^Filters/ }).click()
    await expect(page.getByLabel('Sort distributions')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Access' })).toBeVisible()
  })

  test('the choice All, Open and On request is in the URL and narrows the table', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await page.getByRole('button', { name: /^Filters/ }).click()
    const choice = page.getByRole('group', { name: 'Access' })
    await expect(choice.getByRole('button', { name: /^All/ })).toBeVisible()
    await choice.getByRole('button', { name: /^On request/ }).click()
    await expect(page).toHaveURL(/access=closed/)
    await expect(rows(page)).toHaveCount(6)
    for (const text of await rows(page).allTextContents()) {
      expect(text).toContain('On request')
    }
    await page.goBack()
    await expect(rows(page)).toHaveCount(10)
    await page.goto('/datasets/transport?access=open')
    await expect(closedRows(page)).toHaveCount(0)
  })

  test('the whole row opens the distribution, and the Request access link of a row goes to its request step instead', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await rows(page)
      .first()
      .click({ position: { x: 400, y: 20 } })
    await expect(page).toHaveURL(/\/distributions\/transport\.d00$/)

    await page.goto('/datasets/transport')
    await closedRows(page)
      .first()
      .getByRole('link', { name: /^Request access to/ })
      .click()
    await expect(page).toHaveURL(/\/distributions\/transport\.d03\/request$/)
    await expect(
      page.getByRole('heading', { name: 'Request access', level: 1 }),
    ).toBeVisible()
  })

  test('keeps one link per row to the distribution, beside the provider pages, which shows the focus; text in the row can be selected without opening it', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    const row = rows(page).first()
    await expect(row.locator('[data-row-link]')).toHaveCount(1)
    await expect(
      row.locator('a:not([data-row-link])[href^="/providers/"]'),
    ).toHaveCount(2)
    const link = row.locator('[data-row-link]')
    await link.focus()
    await expect(link).toBeFocused()
    const ring = await link.evaluate(
      (element) => getComputedStyle(element).outlineStyle,
    )
    expect(ring).toBe('solid')
    // Dragging over text selects it; the click that ends the drag must not open the page.
    const box = (await row.locator('td').nth(3).boundingBox())!
    await page.mouse.move(box.x + 4, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, {
      steps: 5,
    })
    await page.mouse.up()
    await expect(page).toHaveURL(/\/datasets\/transport$/)
  })

  test('a provider cut to the first name keeps the others in a popover', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    const more = page.getByRole('button', { name: /All providers/ }).first()
    await more.click()
    await expect(
      page.getByRole('dialog', { name: 'All providers' }),
    ).toContainText('SASA')
    await expect(page).toHaveURL(/\/datasets\/transport$/)
  })
})

test.describe('the distributions of a dataset on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  const sideways = (page: Page) =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    )

  test('turns the rows into cards that do not scroll the page sideways', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await expect(page.getByText('Timetable d00')).toBeVisible()
    await expect(page.locator('thead')).toBeHidden()
    expect(await sideways(page)).toBe(false)
    await page.goto(
      '/datasets/transport?provider=SASA&provider=municipality-of-bolzano',
    )
    await expect(page.getByText('Timetable d02')).toBeVisible()
    expect(await sideways(page)).toBe(false)
    await scan(page, 'distributions-phone')
  })

  test('has the request link on a card on request, and the whole card opens the distribution', async ({
    page,
  }) => {
    await page.goto('/datasets/transport?access=closed')
    const card = page.locator(
      'ul[aria-label="Distributions of this dataset"] > li',
    )
    await expect(card.first()).toContainText('On request')
    await card
      .first()
      .getByRole('link', { name: /^Request access to/ })
      .click()
    await expect(page).toHaveURL(/\/request$/)
    await page.goBack()
    await card.first().click({ position: { x: 150, y: 20 } })
    await expect(page).toHaveURL(/\/distributions\/transport\.d03$/)
  })

  test('opens the filters in a sheet with the count to show', async ({
    page,
  }) => {
    await page.goto('/datasets/transport')
    await page.getByRole('button', { name: /^Filters/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: /^Realtime/ }).click()
    await expect(
      sheet.getByRole('button', { name: 'Show 9 distributions' }),
    ).toBeVisible()
    await scan(page, 'distributions-sheet')
    await sheet.getByRole('button', { name: 'Show 9 distributions' }).click()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(/nature=realtime/)
    expect(await sideways(page)).toBe(false)
  })
})
