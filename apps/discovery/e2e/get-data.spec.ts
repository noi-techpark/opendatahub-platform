import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'
import { pick } from './select.ts'

// The catalog of the local ecosystem has no data service with the access fields yet, so the pages
// are opened over responses the specs answer themselves. Every address below is invented, which is
// how the specs also show that the tab follows the catalog and writes none of its own.
const apiHost = 'https://content.example.test'

const service = {
  id: 'content-api',
  title: { en: 'Content API' },
  endpointURL: `${apiHost}/v1`,
  endpointDescription: `${apiHost}/v1/apispec`,
  authentication: 'optional',
  documentation: 'https://docs.example.test/content',
  maxPageSize: 50,
}

function distribution(id: string, options: object = {}) {
  return {
    id,
    datasetId: 'sample',
    detail: { en: { title: id, description: 'A distribution.' } },
    hasLanguage: ['en'],
    providers: [{ provider: { name: 'Open Provider' }, closed: false }],
    standard: { name: 'opendatahub-content', entity: 'Poi' },
    mediaType: 'application/json',
    nature: 'static',
    lifecycle: 'supported',
    accessURL: `${apiHost}/v1/Poi?tagfilter=museum`,
    accessService: 'content-api',
    enhancement: { facts: [] },
    health: 'unknown',
    ...options,
  }
}

const distributions = {
  'sample.open': distribution('sample.open'),
  'sample.closed': distribution('sample.closed', {
    providers: [
      {
        provider: {
          id: 'municipality-of-merano',
          name: 'Municipality of Merano',
        },
        closed: true,
        accessRequest: 'mailto:ask@example.test',
      },
    ],
  }),
  'sample.gtfs': distribution('sample.gtfs', {
    standard: { name: 'gtfs' },
    mediaType: 'application/zip',
    accessURL: 'https://files.example.test/feeds/static.zip',
    accessService: undefined,
  }),
}

const dataset = {
  id: 'sample',
  detail: { en: { title: 'Sample dataset' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access: 'open',
  distributions: [],
  dataServices: [service],
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
}

async function stubCatalog(page: Page) {
  await page.route(/\/v1\/(distributions|datasets|tools)\b/, (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: cors })
    const path = new URL(request.url()).pathname
    const detail = path.match(/\/v1\/distributions\/([^/]+)$/)
    if (detail) {
      const found = distributions[detail[1] as keyof typeof distributions]
      return found
        ? route.fulfill({ json: found, headers: cors })
        : route.fulfill({
            status: 404,
            json: { title: 'Not found' },
            headers: cors,
          })
    }
    if (path.endsWith('/schema'))
      return route.fulfill({
        status: 404,
        json: { title: 'Not found' },
        headers: cors,
      })
    if (path.endsWith('/v1/tools'))
      return route.fulfill({ json: { items: [] }, headers: cors })
    return route.fulfill({ json: dataset, headers: cors })
  })
}

const tab = (page: Page) =>
  page.getByRole('navigation', { name: 'Distribution sections' })

const overflows = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )

test.describe('the API & download tab', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('is the second tab and shows Try it, then Fetch every record, from the catalog', async ({
    page,
  }) => {
    await page.goto('/distributions/sample.open')
    const links = await tab(page).getByRole('link').allTextContents()
    expect(links.slice(0, 2).map((text) => text.trim())).toEqual([
      'Overview',
      'API & download',
    ])
    await tab(page).getByRole('link', { name: 'API & download' }).click()
    await expect(page).toHaveURL(/\/distributions\/sample\.open\/get-data$/)

    const panel = page.locator('[data-test="get-data"]')
    await expect(
      panel.getByRole('heading', { name: 'Get this data in your code' }),
    ).toBeVisible()
    await expect(panel.getByText('Token optional')).toBeVisible()
    const headings = await panel
      .getByRole('heading', { level: 3 })
      .allTextContents()
    expect(headings).toEqual([
      'Address',
      'What this request does',
      'Good to know',
    ])
    const ways = panel.getByRole('tablist', { name: 'Ways to get this data' })
    await expect(ways.getByRole('tab')).toHaveText([
      'Try it',
      'Fetch every record',
    ])
    await expect(ways.getByRole('tab', { name: 'Try it' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(panel).toContainText(`${apiHost}/v1/Poi?tagfilter=museum`)
    await expect(panel.getByRole('tabpanel').last()).toContainText(
      'pagenumber=1&pagesize=10',
    )
    await ways.getByRole('tab', { name: 'Fetch every record' }).click()
    await expect(page).toHaveURL(/way=all/)
    await expect(panel.getByRole('tabpanel').last()).toContainText(
      'pagenumber=1&pagesize=50',
    )
    await expect(
      panel.getByRole('link', { name: 'Content API: documentation' }),
    ).toHaveAttribute('href', 'https://docs.example.test/content')
    await expect(
      panel.getByRole('link', { name: 'Content API: OpenAPI description' }),
    ).toHaveAttribute('href', `${apiHost}/v1/apispec`)
    await expect(
      panel.getByRole('link', { name: 'Create a token' }),
    ).toHaveAttribute('href', /\/credentials\/new$/)
    await scan(page, 'get-data')
  })

  test('colours the code and copies it as plain text', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/distributions/sample.open/get-data')
    const panel = page.locator('[data-test="get-data"]')
    await expect(panel.locator('.hljs-string').first()).toBeVisible()
    await panel.getByRole('button', { name: 'Copy code' }).click()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain(
      `${apiHost}/v1/Poi?tagfilter=museum&pagenumber=1&pagesize=10`,
    )
    expect(copied).not.toContain('<span')
    expect(copied).not.toContain('hljs')
  })

  test('keeps the language in the link, shares it between the ways and remembers it', async ({
    page,
  }) => {
    await page.goto('/distributions/sample.open/get-data')
    const panel = page.locator('[data-test="get-data"]')
    await panel.getByRole('tab', { name: 'Python' }).click()
    await expect(page).toHaveURL(/view=python/)
    await panel.getByRole('tab', { name: 'Fetch every record' }).click()
    await expect(
      panel.getByRole('tab', { name: 'Python', selected: true }),
    ).toHaveCount(1)

    await page.goto('/distributions/sample.closed/get-data')
    await expect(
      panel.getByRole('tab', { name: 'Python', selected: true }),
    ).toHaveCount(1)

    await page.goto('/distributions/sample.open/get-data?view=go')
    await expect(
      panel.getByRole('tab', { name: 'Go', selected: true }),
    ).toHaveCount(1)
    await expect(panel.getByRole('tabpanel').last()).toContainText(
      'package main',
    )
  })

  test('the two sets of tabs are named apart and reached with the keyboard', async ({
    page,
  }) => {
    await page.goto('/distributions/sample.open/get-data')
    const panel = page.locator('[data-test="get-data"]')
    const lists = panel.getByRole('tablist')
    await expect(lists).toHaveCount(2)
    await expect(lists.nth(0)).toHaveAccessibleName('Ways to get this data')
    await expect(lists.nth(1)).toHaveAccessibleName(/^Try it: Language/)
    await panel.getByRole('tab', { name: 'Try it' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(
      panel.getByRole('tab', { name: 'Fetch every record' }),
    ).toBeFocused()
    await expect(
      panel.getByRole('tab', { name: 'Fetch every record' }),
    ).toHaveAttribute('aria-selected', 'true')
    await panel.getByRole('tab', { name: 'curl' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(panel.getByRole('tab', { name: 'Python' })).toBeFocused()
  })

  test('the copy buttons are icons with a name, and say Copied', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/distributions/sample.open/get-data')
    const panel = page.locator('[data-test="get-data"]')
    for (const name of ['Copy address', 'Copy code']) {
      const button = panel.getByRole('button', { name })
      await expect(button).toHaveText('')
      await expect(button).toHaveAttribute('title', name)
    }
    await panel.getByRole('button', { name: 'Copy address' }).click()
    await expect(
      panel.getByRole('status').filter({ hasText: 'Copied' }),
    ).toHaveCount(1)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `${apiHost}/v1/Poi?tagfilter=museum`,
    )
  })

  test('asks for a token for closed records and leads to the request step', async ({
    page,
  }) => {
    await page.goto('/distributions/sample.closed/get-data')
    const panel = page.locator('[data-test="get-data"]')
    await expect(
      panel.getByText('Token needed for closed records').first(),
    ).toBeVisible()
    const notice = panel.locator('[data-test="token-notice"]')
    await expect(notice).toContainText('Municipality of Merano restricts')
    await expect(
      notice.getByRole('link', { name: 'Request access' }),
    ).toHaveAttribute('href', '/distributions/sample.closed/request')
    await expect(
      notice.getByRole('link', { name: 'Create a token' }),
    ).toBeVisible()
    await expect(panel.getByRole('tabpanel').first()).toContainText('Required')
    await scan(page, 'get-data-closed')
  })

  test('offers the token guide and no links for a file without a data service', async ({
    page,
  }) => {
    await page.goto('/distributions/sample.gtfs/get-data')
    const panel = page.locator('[data-test="get-data"]')
    await expect(panel.getByText('No token needed')).toBeVisible()
    await expect(
      panel
        .locator('[data-test="token-notice"]')
        .getByText('A token gives you greater quotas'),
    ).toBeVisible()
    await expect(panel.locator('[data-test="service-link"]')).toHaveCount(0)
    await expect(
      panel.getByRole('heading', { name: /^Download / }),
    ).toBeVisible()
    await expect(panel.getByRole('tabpanel')).toContainText(
      'https://files.example.test/feeds/static.zip',
    )
    await scan(page, 'get-data-file')
  })

  test('speaks German', async ({ page }) => {
    await page.goto('/distributions/sample.open/get-data')
    await pick(page.getByRole('combobox', { name: 'Language' }), 'de')
    await expect(
      page.getByRole('heading', { name: 'Diese Daten in Ihrem Code nutzen' }),
    ).toBeVisible()
    await expect(page.getByText('Alle Datensätze abrufen')).toBeVisible()
    await scan(page, 'get-data-de')
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 800 } })

    for (const id of ['sample.open', 'sample.closed', 'sample.gtfs']) {
      test(`does not scroll the page sideways: ${id}`, async ({ page }) => {
        await page.goto(`/distributions/${id}/get-data`)
        await expect(page.locator('[data-test="get-data"]')).toBeVisible()
        expect(await overflows(page)).toBe(false)
        await page
          .locator('[data-test="get-data"]')
          .getByRole('tab', { name: 'Java' })
          .first()
          .click()
        expect(await overflows(page)).toBe(false)
        await scan(page, `get-data-phone-${id}`)
      })
    }
  })
})
