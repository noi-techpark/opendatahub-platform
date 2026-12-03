import { expect, test, type Page, type Route } from '@playwright/test'
import { scan } from './axe.ts'

// A provider and its datasets, answered by the specs themselves so the page does not depend on
// what the local catalog registers.
const provider = {
  id: 'a22',
  name: 'A22',
  description: {
    en: 'The company that runs the A22 Brenner motorway, 314 km from the Brenner Pass to Modena.',
  },
  profile:
    '<p>Along the motorway, A22 runs sensors that count vehicles and stations that watch the weather.</p>' +
    '<blockquote><p>Data we collect to run the motorway is useful well beyond it.</p></blockquote>' +
    '<p>Most of it is open under <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.</p>',
  website: 'https://www.autobrennero.it',
  email: 'opendata@autobrennero.example',
  datasetCount: 14,
  collectionCount: 7,
}

const collections = [
  'air-quality',
  'parking-stations',
  'road-weather',
  'traffic',
  'traffic-events',
  'travel-times',
  'webcams',
]

const datasets = Array.from({ length: 14 }, (_, index) => {
  const collectionId = collections[index % collections.length]!
  const realtime = index % 2 === 1
  return {
    id: `${collectionId}.a22${realtime ? '.latest' : ''}`,
    collectionId,
    title: {
      en: `${collectionId.replace('-', ' ')} by A22, ${realtime ? 'timeseries' : 'static'}`,
    },
    standard: { name: 'opendatahub-timeseries' },
    mediaType: 'application/json',
    nature: realtime ? 'realtime' : 'static',
    lifecycle: 'supported',
    closed: index === 3,
    accessURL: 'https://api.example/',
    health: 'reachable',
    providers: [
      {
        provider: { id: 'a22', name: 'A22' },
        technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
        license: index === 3 ? undefined : 'CC0-1.0',
        closed: index === 3,
        accessRequest:
          index === 3 ? 'mailto:opendata@autobrennero.example' : undefined,
      },
    ],
  }
})

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
}

async function stubCatalog(page: Page) {
  const answer = (json: () => unknown) => (route: Route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : route.fulfill({ json: json(), headers: cors })
  await page.route(
    /\/v1\/providers\/a22$/,
    answer(() => provider),
  )
  await page.route(/\/v1\/providers\/nobody$/, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'https://opendatahub.com/problems/not-found',
            title: 'Not found',
            status: 404,
            detail: 'provider nobody not found',
          }),
          headers: cors,
        }),
  )
  await page.route(/\/v1\/datasets\?/, (route) => {
    const url = new URL(route.request().url())
    const number = Number(url.searchParams.get('pagenumber') ?? 1)
    const size = Number(url.searchParams.get('pagesize') ?? 50)
    return answer(() => ({
      items: datasets.slice((number - 1) * size, number * size),
      total: datasets.length,
      totalPages: Math.ceil(datasets.length / size),
      pagenumber: number,
      pagesize: size,
    }))(route)
  })
  await page.route(/\/v1\/collections\/[a-z-]+$/, (route) => {
    const id = route.request().url().split('/').pop()!
    return answer(() => ({
      id,
      detail: {
        en: {
          title: id.replace('-', ' ').replace(/^./, (c) => c.toUpperCase()),
        },
      },
      hasLanguage: ['en'],
      datasets: [],
    }))(route)
  })
}

const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )

test.describe('the provider page', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('tells the story first, with the contact panel beside the title', async ({
    page,
  }) => {
    await page.goto('/providers/a22')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('A22')
    await expect(page.getByText('Thank you to A22')).toBeVisible()
    const title = await page.getByRole('heading', { level: 1 }).boundingBox()
    const contact = await page
      .getByRole('heading', { name: 'Contact' })
      .boundingBox()
    expect(contact!.x).toBeGreaterThan(title!.x + title!.width)
    expect(contact!.y).toBeLessThan(title!.y + 120)
    await expect(page.locator('tbody tr')).toHaveCount(10)
    await expect(page.getByText('14 datasets in 7 collections')).toBeVisible()
    await scan(page, 'provider')
  })

  test('pages through its datasets, in the URL', async ({ page }) => {
    await page.goto('/providers/a22')
    await page
      .getByRole('navigation', { name: 'Pages of datasets' })
      .getByRole('button', { name: 'Page 2' })
      .click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.locator('tbody tr')).toHaveCount(4)
  })

  test('has a page for an id no provider has', async ({ page }) => {
    await page.goto('/providers/nobody')
    await expect(page.getByText('Provider not found')).toBeVisible()
  })
})

test.describe('the provider page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('puts the title, the story, the contact and the data in that order, without sideways scroll', async ({
    page,
  }) => {
    await page.goto('/providers/a22')
    await expect(page.getByText('Air quality').first()).toBeVisible()
    const top = async (name: string) =>
      (await page.getByRole('heading', { name, exact: true }).boundingBox())!.y
    const order = [
      await top('A22'),
      await top('About A22'),
      await top('Contact'),
      await top('Data shared by A22'),
    ]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(await sideways(page)).toBe(false)
    await scan(page, 'provider-phone')
  })
})
