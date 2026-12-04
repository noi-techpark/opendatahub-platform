import { expect, test, type Page } from '@playwright/test'

const entries = [
  {
    id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    kind: 'deprecation',
    severity: 'breaking',
    title: {
      en: 'The flat station endpoint drops the field scode',
      de: 'Der flache Stationsendpunkt verliert das Feld scode',
    },
    body: {
      en: '<p>Read <b>stationcode</b> instead.</p><script>window.ran = true</script>',
    },
    publishedAt: '2026-12-01T09:00:00Z',
    effectiveAt: '2099-03-01T00:00:00Z',
    subjects: [
      {
        type: 'data-service',
        id: 'opendatahub-timeseries-api',
        operation: 'GET /v2/flat/{stationType}',
        fields: { deprecated: ['scode'] },
        name: { en: 'Open Data Hub timeseries API' },
        url: 'https://docs.example/timeseries',
      },
    ],
  },
  {
    id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a08',
    kind: 'release',
    severity: 'info',
    title: { en: 'Parking stations of Merano' },
    publishedAt: '2026-11-20T09:00:00Z',
    subjects: [
      {
        type: 'collection',
        id: 'parking-stations',
        name: { en: 'Parking stations' },
      },
    ],
  },
]

/** Answers the catalog's changelog; each request is kept so a test can read its query. */
async function stubCatalog(page: Page, status = 200) {
  const asked: URL[] = []
  await page.route('http://catalog.localhost:8800/v1/changelog*', (route) => {
    const url = new URL(route.request().url())
    asked.push(url)
    const size = Number(url.searchParams.get('pagesize'))
    return route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        items: entries.slice(0, size),
        total: entries.length,
        totalPages: 1,
        pagenumber: 1,
        pagesize: size,
        facets: { kind: [], severity: [] },
      }),
    })
  })
  return asked
}

test.describe('the opendatahub-changelog element on its demo page', () => {
  test('shows the newest entries with the breaking one marked and dates of the reader', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/demo.html')
    const element = page.locator('#all')
    await expect(element.getByRole('listitem')).toHaveCount(2)
    await expect(element.getByText('Breaking')).toBeVisible()
    await expect(
      element.getByRole('link', {
        name: 'The flat station endpoint drops the field scode',
      }),
    ).toHaveAttribute(
      'href',
      'http://discovery.localhost:8800/changelog/0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    )
    await expect(element.locator('time').first()).toHaveAttribute(
      'title',
      '1 Dec 2026, 09:00 UTC',
    )
  })

  test('sends the filters of its attributes and links to the same list in discovery', async ({
    page,
  }) => {
    const asked = await stubCatalog(page)
    await page.goto('/demo.html')
    const element = page.locator('#filtered')
    await expect(element.getByRole('listitem')).toHaveCount(2)
    const query = asked.find((url) => url.searchParams.get('pagesize') === '3')!
    expect(query.searchParams.getAll('subject')).toEqual([
      'collection:parking-stations',
      'data-service:opendatahub-timeseries-api',
    ])
    expect(query.searchParams.getAll('kind')).toEqual([
      'deprecation',
      'removal',
    ])
    expect(query.searchParams.getAll('severity')).toEqual(['breaking'])
    await expect(
      element.getByRole('link', { name: 'Alle Änderungen' }),
    ).toHaveAttribute(
      'href',
      'http://discovery.localhost:8800/changelog?subject=collection:parking-stations&subject=data-service:opendatahub-timeseries-api&kind=deprecation&kind=removal&severity=breaking',
    )
    await expect(
      element.getByText('Der flache Stationsendpunkt verliert das Feld scode'),
    ).toBeVisible()
  })

  test('unfolds an entry in place, its body sanitised, and the link navigates in place', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/demo.html')
    const element = page.locator('#all')
    await element.getByText('Details').first().click()
    await expect(element.getByText('stationcode')).toBeVisible()
    await expect(element.getByText('GET /v2/flat/{stationType}')).toBeVisible()
    expect(await page.evaluate(() => 'ran' in window)).toBe(false)
    await page.route('http://discovery.localhost:8800/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: 'discovery',
      }),
    )
    await element.getByRole('link', { name: 'Open entry' }).click()
    await expect(page).toHaveURL(
      'http://discovery.localhost:8800/changelog/0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
    )
  })

  test('speaks the language of the page around it and takes the page’s colours', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/demo.html')
    const element = page.locator('#partner')
    await expect(
      element.getByRole('link', { name: 'Tutte le modifiche' }),
    ).toBeVisible()
    const color = await element
      .getByRole('link', { name: 'Tutte le modifiche' })
      .evaluate((link) => getComputedStyle(link).color)
    expect(color).toBe('rgb(0, 94, 184)')
  })

  test('says when the catalog cannot be read and offers to try again', async ({
    page,
  }) => {
    await stubCatalog(page, 502)
    await page.goto('/demo.html')
    const element = page.locator('#all')
    await expect(
      element.getByText('The changes could not be loaded.'),
    ).toBeVisible()
    await expect(
      element.getByRole('button', { name: 'Try again' }),
    ).toBeVisible()
  })

  test('does not scroll sideways at the width of a phone', async ({ page }) => {
    await stubCatalog(page)
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/demo.html')
    await expect(page.locator('#all').getByRole('listitem')).toHaveCount(2)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
