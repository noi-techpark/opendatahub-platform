import { expect, test, type Page } from '@playwright/test'
import { placed, stubMapStyle, stubTimeseriesApi } from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  signInAs,
  withLanguages,
} from './support.ts'
import { readFileSync } from 'node:fs'

const persona = 'user'
const live = 'sta-public-transport.gtfs-rt-vehicle-positions-json'
const cors = { 'access-control-allow-origin': '*' }

const sample = (name: string) =>
  readFileSync(
    new URL(
      `../../../packages/catalog-ui/test/samples/${name}`,
      import.meta.url,
    ),
    'utf8',
  )

async function stubFeeds(page: Page) {
  await page.route('https://gtfs.api.opendatahub.com/v1/realtime/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: sample('gtfs-rt-vehicle-positions.json'),
    }),
  )
}

const query = (page: Page) => new URL(page.url()).searchParams

test.describe('a view by its address', () => {
  withLanguages(test, [persona])

  test('opens the view of the path, keeps other parameters, and Back and Forward move between views', async ({
    page,
  }) => {
    await signInAs(page, persona, '/credentials?utm_source=mail')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 1, name: 'Credentials & tokens' }),
    ).toBeVisible()

    await page.reload()
    await expect(
      main.getByRole('heading', { level: 1, name: 'Credentials & tokens' }),
    ).toBeVisible()
    expect(query(page).get('utm_source')).toBe('mail')

    await page
      .getByRole('navigation', { name: 'Account' })
      .getByRole('link', { name: 'Profile' })
      .click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(
      main.getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeVisible()

    await page.goBack()
    await expect(page).toHaveURL(/\/credentials\?utm_source=mail$/)
    await expect(
      main.getByRole('heading', { level: 1, name: 'Credentials & tokens' }),
    ).toBeVisible()
    await page.goForward()
    await expect(page).toHaveURL(/\/profile$/)
  })

  test('puts nothing of a dialog that asks, or of a token, in the address', async ({
    page,
  }) => {
    await signInAs(page, persona, '/credentials/new')
    await page.getByLabel('Name').first().fill('ci')
    await page.waitForTimeout(500)
    expect(new URL(page.url()).search).toBe('')
  })
})

test.describe('the maps of the dashboard in its address', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  async function twoMaps(page: Page) {
    await stubTimeseriesApi(page)
    await stubMapStyle(page)
    await stubFeeds(page)
    await page.addInitScript(() => {
      document.addEventListener('odh-map-state', (event) => {
        const maps = Array.from(document.querySelectorAll('odh-map-view'))
        const states = ((window as { __states?: unknown[][] }).__states ??= [])
        const index = maps.indexOf(event.target as Element)
        ;(states[index] ??= []).push((event as CustomEvent).detail)
      })
    })
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
      placed(
        'a',
        'odh-map-view',
        { title: 'First', layers: ['sta-public-transport'] },
        { x: 0, y: 0, w: 12, h: 7 },
      ),
      placed(
        'b',
        'odh-map-view',
        { title: 'Second', layers: ['sta-public-transport'] },
        { x: 0, y: 7, w: 12, h: 7 },
      ),
    ])
  }

  const lastState = (page: Page, index: number) =>
    page.evaluate(
      (at) =>
        (
          window as {
            __states?: {
              zoom: number
              center: number[]
              active: string[]
            }[][]
          }
        ).__states?.[at]?.at(-1),
      index,
    )

  test('lands on the layers and the view of each map, and keeps the two maps apart', async ({
    page,
  }) => {
    await twoMaps(page)
    await page.goto(`/?a.layers=${live}&a.map=11/46.5/11.35`)
    const first = page.locator('odh-map-view').nth(0)
    const second = page.locator('odh-map-view').nth(1)
    await expect(
      first.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await expect(
      second.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toHaveCount(0)
    await expect
      .poll(async () => (await lastState(page, 0))?.zoom)
      .toBeCloseTo(11, 1)
    expect((await lastState(page, 0))?.center[0]).toBeCloseTo(11.35, 2)
    expect((await lastState(page, 0))?.active).toEqual([live])
    expect((await lastState(page, 1))?.active).toEqual(['sta-public-transport'])

    const feeds = second.getByRole('list', {
      name: 'Datasets of STA public transport',
    })
    await feeds
      .getByText(/vehicle positions/i)
      .first()
      .click()
    await expect(
      second.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await expect
      .poll(() => query(page).get('b.layers'))
      .toBe(`sta-public-transport,${live}`)
    expect(query(page).get('a.layers')).toBe(live)
    expect(query(page).get('a.map')).toBe('11/46.5/11.35')

    await page.reload()
    await expect(
      page
        .locator('odh-map-view')
        .nth(1)
        .getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await expect(
      page
        .locator('odh-map-view')
        .nth(0)
        .getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    expect(query(page).get('b.layers')).toBe(`sta-public-transport,${live}`)
  })

  test('puts a chosen place in the address, brings it back on a reload and closes it on Back', async ({
    page,
  }) => {
    await twoMaps(page)
    await page.goto(`/?a.layers=${live}`)
    const map = page.locator('odh-map-view').nth(0)
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: /^213 .*vehicle positions/i })
      .click()
    await expect(
      map.getByRole('dialog').getByRole('heading', { name: '213' }),
    ).toBeVisible()
    await expect.poll(() => query(page).get('a.sel')).toMatch(/^[^:]+:\d+$/)
    expect(query(page).get('b.sel')).toBeNull()
    // The map flies to the place; the address is written once it has settled.
    await expect
      .poll(async () => {
        const before = query(page).get('a.map')
        await page.waitForTimeout(800)
        return before !== null && before === query(page).get('a.map')
      })
      .toBe(true)

    await page.reload()
    await expect(
      page
        .locator('odh-map-view')
        .nth(0)
        .getByRole('dialog')
        .getByRole('heading', { name: '213' }),
    ).toBeVisible()

    await page.goBack()
    await expect(
      page.locator('odh-map-view').nth(0).getByRole('dialog'),
    ).toBeHidden()
    expect(query(page).get('a.sel')).toBeNull()
  })

  test('puts the rail search in the address and takes it back from there', async ({
    page,
  }) => {
    await twoMaps(page)
    await page.goto('/')
    const rail = page
      .locator('odh-map-view')
      .nth(1)
      .getByRole('complementary', { name: 'Collections' })
    await rail.getByRole('searchbox').fill('transport')
    await expect.poll(() => query(page).get('b.q')).toBe('transport')
    expect(query(page).get('a.q')).toBeNull()
    await page.reload()
    await expect(
      page
        .locator('odh-map-view')
        .nth(1)
        .getByRole('complementary', { name: 'Collections' })
        .getByRole('searchbox'),
    ).toHaveValue('transport')
  })

  test('keeps the view of each map through Customise and Cancel, and drops the parameters of a removed map', async ({
    page,
  }) => {
    await twoMaps(page)
    await page.goto('/?a.map=11/46.5/11.35&b.map=12/46.4/11.3')
    await expect(
      page
        .locator('odh-map-view')
        .nth(1)
        .getByRole('complementary', { name: 'Collections' }),
    ).toBeVisible()
    await expect
      .poll(async () => (await lastState(page, 1))?.zoom)
      .toBeCloseTo(12, 1)
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await page.waitForTimeout(600)
    expect(query(page).get('a.map')).toBe('11/46.5/11.35')
    expect(query(page).get('b.map')).toBe('12/46.4/11.3')

    await page
      .getByRole('button', { name: /^Remove / })
      .first()
      .click()
    await expect.poll(() => query(page).get('a.map')).toBeNull()
    expect(query(page).get('b.map')).toBe('12/46.4/11.3')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.waitForTimeout(600)
    expect(query(page).get('b.map')).toBe('12/46.4/11.3')
  })
})
