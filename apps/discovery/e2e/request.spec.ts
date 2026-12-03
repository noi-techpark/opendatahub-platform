import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'

// A dataset on request throughout and one distribution of it, answered by the specs themselves: no
// dataset of the local catalog is closed throughout.
const provider = {
  provider: { id: 'a22', name: 'A22' },
  technicalProvider: { id: 'noi-techpark', name: 'NOI Techpark' },
  closed: true,
  accessRequest: 'https://opendatahub.com/contact/',
}

const summary = {
  id: 'toll.traffic',
  datasetId: 'toll',
  title: { en: 'Traffic on the A22' },
  standard: { name: 'opendatahub-timeseries' },
  mediaType: 'application/json',
  nature: 'realtime',
  lifecycle: 'supported',
  closed: true,
  accessURL: 'https://api.example/v2/traffic',
  health: 'reachable',
  providers: [provider],
}

const dataset = {
  id: 'toll',
  detail: { en: { title: 'Toll stations', description: 'Traffic at tolls.' } },
  hasLanguage: ['en'],
  categories: ['mobility'],
  tags: [],
  standards: [],
  natures: [],
  licenses: [],
  owners: [],
  access: 'closed',
  distributions: [summary],
  dataServices: [],
}

const distribution = {
  ...summary,
  detail: { en: { title: 'Traffic on the A22' } },
  hasLanguage: ['en'],
  enhancement: { facts: [] },
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
}

async function stubCatalog(page: Page) {
  const answer = (pattern: RegExp, json: object) =>
    page.route(pattern, (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: cors })
        : route.fulfill({ json, headers: cors }),
    )
  await answer(/\/v1\/datasets\/toll$/, dataset)
  await answer(/\/v1\/distributions\/toll\.traffic$/, distribution)
  await answer(/\/v1\/distributions\/toll\.traffic\/schema$/, {
    distributionId: 'toll.traffic',
    recordCount: 0,
    fields: [],
  })
  await answer(/\/v1\/tools$/, { items: [] })
}

const sideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )

test.describe('a dataset on request throughout', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('is tagged, and its header has the one primary Request access', async ({
    page,
  }) => {
    await page.goto('/datasets/toll')
    const header = page.locator('main header').first()
    await expect(header).toContainText('On request')
    const ask = header.getByRole('link', { name: 'Request access' })
    await expect(ask).toHaveAttribute('href', '/datasets/toll/request')
    await ask.click()
    await expect(page).toHaveURL(/\/datasets\/toll\/request$/)
  })

  test('the request step says what, who, where and what next, and opens a prefilled email in the same tab', async ({
    page,
  }) => {
    await page.goto('/datasets/toll/request')
    await expect(
      page.getByRole('heading', { name: 'Request access', level: 1 }),
    ).toBeVisible()
    const summaryList = page.locator('dl').first()
    await expect(summaryList).toContainText('1 distributions of Toll stations')
    await expect(summaryList).toContainText('A22')
    await expect(summaryList).toContainText('help@')
    await expect(page.getByText('What to write')).toHaveCount(0)
    await expect(
      page.getByRole('heading', { name: 'What happens next' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Copy the email address' }),
    ).toBeVisible()
    const go = page.getByRole('link', { name: 'Send request' })
    const href = (await go.getAttribute('href'))!
    expect(href).toMatch(/^mailto:help@[^?]+\?subject=/)
    const query = new URLSearchParams(href.split('?')[1])
    expect(query.get('subject')).toBe('Access request: Toll stations')
    expect(query.get('body')).toContain('Dataset: Toll stations (toll)')
    expect(query.get('body')).toContain('/datasets/toll')
    expect(query.get('body')).toContain('Decided by: A22')
    await expect(go).not.toHaveAttribute('target', /.+/)
    await expect(
      page.locator('a[href^="https://opendatahub.com"]'),
    ).toHaveCount(0)
    await page.getByRole('link', { name: 'Cancel' }).click()
    await expect(page).toHaveURL(/\/datasets\/toll$/)
    await scan(page, 'dataset-request')
  })
})

test.describe('a distribution on request', () => {
  test.beforeEach(async ({ page }) => {
    await stubCatalog(page)
  })

  test('has Request access as its primary action level with the title, and the providers open', async ({
    page,
  }) => {
    await page.goto('/distributions/toll.traffic')
    const header = page.locator('main header').first()
    const ask = header.getByRole('link', { name: 'Request access' })
    await expect(ask).toHaveAttribute(
      'href',
      '/distributions/toll.traffic/request',
    )
    await expect(ask).toHaveClass(/bg-primary/)
    await expect(header.getByText('Open the data')).toHaveCount(0)
    await expect(header.getByRole('button', { name: /^Copy/ })).toHaveCount(0)
    await expect(page.getByText('Without access')).toHaveCount(0)
    await expect(page.getByText('A browser cannot read')).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Providers/ }),
    ).toHaveAttribute('aria-expanded', 'true')
    await scan(page, 'distribution-closed')
  })

  test('shows the access URL and the API documentation in the same link style', async ({
    page,
  }) => {
    await page.goto('/distributions/toll.traffic')
    const link = page.getByRole('link', {
      name: 'https://api.example/v2/traffic',
    })
    const style = await link.evaluate((element) => {
      const css = getComputedStyle(element)
      return [css.color, css.fontFamily, css.textDecorationLine]
    })
    expect(style[2]).toBe('underline')
    expect(style[1]).toContain('mono')
    // The accent green of the design system, as the documentation link is.
    expect(style[0]).toBe('rgb(80, 116, 47)')
  })

  test('the request step is a page of the app and none of its links opens a tab', async ({
    page,
  }) => {
    await page.goto('/distributions/toll.traffic/request')
    await expect(page.locator('dl').first()).toContainText('Traffic on the A22')
    await expect(page.locator('a[target="_blank"]')).toHaveCount(0)
    await scan(page, 'distribution-request')
  })
})

test.describe('the request step on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('fits the screen, with the one primary button in reach', async ({
    page,
  }) => {
    await stubCatalog(page)
    await page.goto('/distributions/toll.traffic/request')
    const go = page.getByRole('link', { name: 'Send request' })
    await expect(go).toBeVisible()
    expect(await sideways(page)).toBe(false)
    await scan(page, 'request-phone')
  })
})

test.describe('the request step with two providers on request', () => {
  test('has a button for each address, naming its providers, and a provider row narrows the step', async ({
    page,
  }) => {
    const two = {
      ...distribution,
      providers: [
        provider,
        {
          provider: { name: 'IDM' },
          closed: true,
          accessRequest: 'mailto:idm@example.org',
        },
      ],
    }
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
    }
    await page.route(/\/v1\/distributions\/toll\.traffic$/, (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: cors })
        : route.fulfill({ json: two, headers: cors }),
    )
    await page.route(/\/v1\/datasets\/toll$/, (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: cors })
        : route.fulfill({ json: dataset, headers: cors }),
    )
    await page.route(/\/v1\/distributions\/toll\.traffic\/schema$/, (route) =>
      route.fulfill({ status: 404, headers: cors, json: {} }),
    )
    await page.route(/\/v1\/tools$/, (route) =>
      route.fulfill({ json: { items: [] }, headers: cors }),
    )
    await page.goto('/distributions/toll.traffic/request')
    const go = page.getByRole('link', { name: 'Send request' })
    await expect(go).toHaveCount(2)
    await expect(go.nth(0)).toHaveAttribute('href', /^mailto:help@/)
    await expect(go.nth(1)).toHaveAttribute(
      'href',
      /^mailto:idm@example\.org\?/,
    )
    await expect(page.getByText('For A22')).toBeVisible()
    await expect(page.getByText('For IDM')).toBeVisible()

    await page.goto('/distributions/toll.traffic')
    await page.getByRole('link', { name: 'Request access' }).last().click()
    await expect(page).toHaveURL(/request\?provider=IDM$/)
    const narrowed = page.getByRole('link', { name: 'Send request' })
    await expect(narrowed).toHaveCount(1)
    await expect(narrowed).toHaveAttribute('href', /^mailto:idm@example\.org\?/)
  })
})
