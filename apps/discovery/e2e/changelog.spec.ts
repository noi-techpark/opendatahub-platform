import { expect, test, type Page, type Route } from '@playwright/test'
import { scan } from './axe.ts'

// The changelog is answered by the spec itself, so the pages do not depend on what the local catalog holds.
const removal = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
  kind: 'removal',
  severity: 'breaking',
  title: { en: 'The flat station endpoint drops the field scode' },
  body: {
    en: '<p>Read the station code from <strong>code</strong> instead.</p>',
  },
  publishedAt: '2026-12-01T09:00:00Z',
  effectiveAt: '2099-03-01T00:00:00Z',
  subjects: [
    {
      type: 'data-service',
      id: 'opendatahub-timeseries-api',
      operation: 'GET /v2/flat/{stationType}',
      fields: { removed: ['scode'] },
      name: { en: 'Open Data Hub timeseries API' },
      url: 'https://docs.opendatahub.com/use-data/time-series-api/reference/',
    },
    {
      type: 'collection',
      id: 'parking-stations',
      name: { en: 'Parking stations' },
    },
  ],
}

const maintenance = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a08',
  kind: 'maintenance',
  severity: 'notice',
  title: { en: 'The timeseries API is down for an upgrade' },
  publishedAt: '2026-11-20T09:00:00Z',
  effectiveAt: '2026-11-28T20:00:00Z',
  effectiveUntil: '2026-11-28T22:00:00Z',
  subjects: [
    {
      type: 'data-service',
      id: 'opendatahub-timeseries-api',
      name: { en: 'Open Data Hub timeseries API' },
    },
  ],
}

const entries = [removal, maintenance]

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
}

const answer = (json: () => unknown) => (route: Route) =>
  route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ json: json(), headers: cors })

function listOf(url: URL) {
  const kinds = url.searchParams.getAll('kind')
  const severities = url.searchParams.getAll('severity')
  const items = entries.filter(
    (entry) =>
      (!kinds.length || kinds.includes(entry.kind)) &&
      (!severities.length || severities.includes(entry.severity)),
  )
  return {
    items,
    total: items.length,
    totalPages: items.length ? 1 : 0,
    pagenumber: 1,
    pagesize: Number(url.searchParams.get('pagesize') ?? 20),
    facets: {
      kind: [
        { value: 'removal', count: 1 },
        { value: 'maintenance', count: 1 },
      ],
      severity: [
        { value: 'breaking', count: 1 },
        { value: 'notice', count: 1 },
      ],
    },
  }
}

const empty = {
  items: [],
  total: 0,
  totalPages: 0,
  pagenumber: 1,
  pagesize: 200,
}

async function stubCatalog(page: Page, requests: URL[] = []) {
  await page.route(/\/v1\/changelog\?/, (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'GET') requests.push(url)
    return answer(() => listOf(url))(route)
  })
  await page.route(
    /\/v1\/changelog\/[0-9a-f-]+$/,
    answer(() => removal),
  )
  await page.route(
    /\/v1\/collections\?/,
    answer(() => ({
      ...empty,
      items: [
        {
          id: 'parking-stations',
          detail: { en: { title: 'Parking stations' } },
        },
      ],
      total: 1,
      totalPages: 1,
    })),
  )
  await page.route(
    /\/v1\/(providers|data-services|tools)$/,
    answer(() => ({ items: [] })),
  )
  await page.route(
    /\/v1\/collections\/parking-stations$/,
    answer(() => ({
      id: 'parking-stations',
      detail: { en: { title: 'Parking stations', description: 'Car parks.' } },
      hasLanguage: ['en'],
      categories: ['mobility'],
      tags: [],
      owners: [],
      licenses: ['CC0-1.0'],
      access: 'open',
      lifecycle: 'supported',
      datasets: [],
      dataServices: [],
    })),
  )
}

const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )

test.describe('the changelog', () => {
  test('lists the entries by month with the counts of each filter', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/changelog')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Changelog',
    )
    await expect(
      page.getByRole('heading', { level: 2, name: 'December 2026' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: 'November 2026' }),
    ).toBeVisible()
    await expect(page.getByText('2 entries')).toBeVisible()
    await expect(page.getByLabel(/^Removal/)).toBeVisible()
    await scan(page, 'changelog')
  })

  test('filters by kind in the address and in the request', async ({
    page,
  }) => {
    const requests: URL[] = []
    await stubCatalog(page, requests)
    await page.goto('/changelog')
    await page.getByText('Maintenance', { exact: true }).first().click()
    await expect(page).toHaveURL(/\/changelog\?kind=maintenance$/)
    await expect
      .poll(() => requests.at(-1)?.searchParams.getAll('kind'))
      .toEqual(['maintenance'])
    await expect(page.getByText('1 entry')).toBeVisible()
    await expect(
      page.getByRole('link', { name: removal.title.en }),
    ).toHaveCount(0)
  })

  test('filters by a subject picked from the designed list', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/changelog')
    const subject = page.getByRole('combobox', {
      name: 'Collection, provider, API or tool',
    })
    await subject.fill('park')
    const option = page.getByRole('option', { name: /Parking stations/ })
    await expect(option).toContainText('Collection')
    await option.click()
    await expect(page).toHaveURL(
      /\/changelog\?subject=collection:parking-stations$/,
    )
    await expect(subject).toHaveValue('')
  })

  test('opens the details of an entry in its row', async ({ page }) => {
    await stubCatalog(page)
    await page.goto('/changelog')
    const toggle = page.getByRole('button', { name: 'Details' }).first()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(
      page.getByRole('region', { name: 'Details' }).first(),
    ).toContainText('Field changes')
  })

  test('opens an entry in place, with what it affects', async ({ page }) => {
    await stubCatalog(page)
    await page.goto('/changelog')
    await page.getByRole('link', { name: removal.title.en }).first().click()
    await expect(page).toHaveURL(`/changelog/${removal.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      removal.title.en,
    )
    await expect(page.getByRole('heading', { name: 'Affects' })).toBeVisible()
    await expect(
      page.getByRole('complementary').getByText('GET /v2/flat/{stationType}'),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Field changes' }),
    ).toBeVisible()
    await scan(page, 'changelog-entry')
  })

  test('shows the recent changes of a collection and warns of a breaking one ahead', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/collections/parking-stations')
    await expect(
      page.getByRole('heading', { name: 'Recent changes' }),
    ).toBeVisible()
    await expect(page.getByText('Breaking change on 1 Mar 2099')).toBeVisible()
    await page
      .getByRole('link', { name: 'All changes for this collection' })
      .click()
    await expect(page).toHaveURL(
      /\/changelog\?subject=collection:parking-stations$/,
    )
  })
})

test.describe('the changelog on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('scrolls only down, on the list and on an entry', async ({ page }) => {
    await stubCatalog(page)
    await page.goto('/changelog')
    await expect(page.getByText('2 entries')).toBeVisible()
    expect(await sideways(page)).toBe(false)
    await scan(page, 'changelog-phone')
    await page.goto(`/changelog/${removal.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await sideways(page)).toBe(false)
  })
})
