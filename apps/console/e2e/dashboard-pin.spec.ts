import { encodePayload } from '@opendatahub/pin'
import { expect, test, type Page } from '@playwright/test'
import {
  consoleUrl,
  links,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  forgetDashboard,
  iamUrl,
  resetDashboard,
  shot,
  signInAs,
  signInAtKeycloak,
  storedDashboard,
  withLanguages,
} from './support.ts'

const persona = 'pipeline-author'

test.describe.configure({ mode: 'serial' })

test.describe('pinning from another tool', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  const frame = (page: Page, name: string) =>
    page.getByRole('main').getByRole('region', { name, exact: true })

  /** Signs in at the overview, then opens the link: a pin link is open to a signed-out visitor. */
  async function openSigned(page: Page, link: string) {
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await page.goto(link)
  }

  const raw = (params: Record<string, string>) =>
    `/pin?${new URLSearchParams(params)}`

  test('asks a signed-out person to sign in first, then shows what is pinned and adds it only on confirmation', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await stubBaseMap(page)
    const bearer = captureBearer(page)
    await page.goto(links.chart)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Sign in to pin to your dashboard',
      }),
    ).toBeVisible()
    await expect(page.getByTestId('pin-signed-out')).toContainText(
      'Analytics wants to add',
    )
    await expect(page.getByTestId('pin-signed-out')).toContainText(
      'Free places, Bolzano',
    )
    await shot(page, 'pin-signed-out-1280')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await signInAtKeycloak(page, persona)

    await expect(
      page.getByRole('heading', { level: 1, name: 'Pin to your dashboard' }),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/pin\?v=1&tool=analytics&kind=chart/)
    const what = page.getByRole('region', { name: 'Free places, Bolzano' })
    await expect(what).toContainText(
      'P05 - Laurin, P06 - Lauben Parking Portici',
    )
    await expect(what).toContainText('Analytics')
    await expect(
      page
        .getByRole('region', { name: 'Preview' })
        .locator('odh-timeseries-chart'),
    ).toBeVisible()
    await expect(
      page.getByText('Pin links are not verified: anyone can write one.'),
    ).toBeVisible()
    await shot(page, 'pin-confirm-1280')
    expect(
      await storedDashboard(page, await bearer),
      'nothing is added before confirming',
    ).toBeNull()

    await page.getByRole('button', { name: 'Pin to dashboard' }).click()
    await expect(page).toHaveURL(/\/\?pinned=1$/)
    await expect(page.getByText('Pinned to your dashboard.')).toBeVisible()
    await expect(frame(page, 'Time series chart')).toBeVisible()
    const stored = await storedDashboard(page, await bearer)
    const chart = stored!.doc.widgets.find(
      (w) => w.type === 'odh-timeseries-chart',
    )!
    expect(chart.pinned).toMatchObject({ tool: 'analytics', kind: 'chart' })
    expect(chart.options).toMatchObject({
      title: 'Free places, Bolzano',
      stations: ['105', '106'],
    })
    expect(chart.options).not.toHaveProperty('apiBase')
    expect(
      stored!.doc.widgets.map((w) => w.type),
      'the standard dashboard is kept with the pin on it',
    ).toContain('console.tools')
    await shot(page, 'pinned-1280')
  })

  test('pins a map of the catalogue from the catalogue API and a table from the Databrowser, and warns about a copy', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await stubBaseMap(page)
    const catalogRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/v1/datasets?'))
        catalogRequests.push(request.url())
    })
    const bearer = captureBearer(page)
    await openSigned(page, links.map)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Pin to your dashboard' }),
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Preview' }).locator('odh-map-view'),
    ).toBeVisible()
    await expect.poll(() => catalogRequests.length).toBeGreaterThan(0)
    expect(catalogRequests[0]).toContain('geospatial=true')
    await page.getByLabel('Title on the dashboard').fill('Parking sensors')
    await page.getByRole('button', { name: 'Pin to dashboard' }).click()
    await expect(page.getByText('Pinned to your dashboard.')).toBeVisible()

    await page.goto(links.table)
    const what = page.getByRole('region', { name: 'Hotels in Merano' })
    await expect(what).toContainText('tourism/Accommodation')
    await expect(what).toContainText('eq(Active,true)')
    await expect(what).toContainText(
      'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
    )
    await page.getByRole('button', { name: 'Pin to dashboard' }).click()
    await expect(page.getByText('Pinned to your dashboard.')).toBeVisible()

    await page.goto(links.table)
    await expect(
      page.getByText('A widget like this is already on your dashboard.'),
    ).toBeVisible()
    await shot(page, 'pin-duplicate-1280')

    const types = (await storedDashboard(page, await bearer))!.doc.widgets.map(
      (w) => w.type,
    )
    expect(
      types.filter((type) => type === 'odh-databrowser-links'),
    ).toHaveLength(2)
    expect(types).toContain('odh-map-view')
  })

  const problems: [string, string, string][] = [
    [
      'a tool the console does not know',
      raw({ v: '1', tool: 'evil', kind: 'chart', payload: encodePayload({}) }),
      'This link comes from a tool the console does not know',
    ],
    [
      'a kind the tool cannot pin',
      raw({
        v: '1',
        tool: 'analytics',
        kind: 'nope',
        payload: encodePayload({}),
      }),
      'This tool cannot pin that kind of thing',
    ],
    [
      'another version',
      raw({
        v: '2',
        tool: 'analytics',
        kind: 'chart',
        payload: encodePayload({}),
      }),
      'This link is from a newer or older version',
    ],
    [
      'a payload over the limit',
      raw({
        v: '1',
        tool: 'analytics',
        kind: 'chart',
        payload: 'A'.repeat(2049),
      }),
      'This pin is too large',
    ],
    [
      'a damaged payload',
      raw({ v: '1', tool: 'analytics', kind: 'chart', payload: 'e30+/=' }),
      'This link could not be read',
    ],
    [
      'no payload',
      raw({ v: '1', tool: 'analytics', kind: 'chart' }),
      'This link is incomplete',
    ],
    [
      'a table address on another site',
      raw({
        v: '1',
        tool: 'databrowser',
        kind: 'table-view',
        payload: encodePayload({
          label: 'x',
          url: 'https://evil.example/dataset/table/tourism/Accommodation',
        }),
      }),
      'The details in this link are not valid',
    ],
    [
      'a script address',
      raw({
        v: '1',
        tool: 'databrowser',
        kind: 'table-view',
        payload: encodePayload({ label: 'x', url: 'javascript:alert(1)' }),
      }),
      'The details in this link are not valid',
    ],
  ]
  for (const [name, link, title] of problems) {
    test(`explains ${name} and adds nothing`, async ({ page }) => {
      const writes: string[] = []
      page.on('request', (request) => {
        if (request.method() === 'PUT' && request.url().startsWith(iamUrl)) {
          writes.push(request.url())
        }
      })
      await openSigned(page, link)
      await expect(
        page.getByRole('alert').filter({ hasText: title }),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Pin to dashboard' }),
      ).toHaveCount(0)
      expect(writes).toEqual([])
      await shot(page, `pin-problem-${name.replaceAll(' ', '-')}-1280`)
    })
  }

  test('explains values the widget could not take, and a link that is cut short', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await openSigned(
      page,
      `/pin?${new URLSearchParams({
        v: '1',
        tool: 'analytics',
        kind: 'chart',
        payload: encodePayload({
          title: 'Too many',
          stationType: 'ParkingStation',
          stations: ['101', '102', '103', '104', '105'],
          dataType: 'free',
          period: '1y',
        }),
      })}`,
    )
    await expect(
      page.getByText(
        /were outside what the widget supports and were adjusted: Stations, Period/,
      ),
    ).toBeVisible()
  })

  test('stops a pin on a full dashboard and says why', async ({ page }) => {
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    const token = await bearer
    const widget = (id: string) => ({
      id,
      type: 'console.tokens',
      options: {},
      layout: {
        lg: { x: 0, y: 0, w: 4, h: 3 },
        md: { x: 0, y: 0, w: 3, h: 3 },
        xs: { x: 0, y: 0, w: 1, h: 3 },
      },
    })
    const full = await page.request.put(
      `${iamUrl}/v1/me/data/console.dashboard`,
      {
        headers: { Authorization: token },
        data: {
          schema: 1,
          updatedAt: new Date().toISOString(),
          custom: [],
          widgets: Array.from({ length: 24 }, (_, index) =>
            widget(`w${index}`),
          ),
        },
      },
    )
    expect(full.ok()).toBe(true)
    await page.goto(links.table)
    await expect(
      page.getByText(
        'Your dashboard already has the most widgets it can hold.',
      ),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Pin to dashboard' }),
    ).toBeDisabled()
    await shot(page, 'pin-full-1280')
    await forgetDashboard(page, token)
  })

  test('says where the pin goes and that it takes the console address of the link', async ({
    page,
  }) => {
    expect(links.chart.startsWith(`${consoleUrl}/pin?`)).toBe(true)
    await stubTimeseriesApi(page)
    await openSigned(page, links.chart)
    await expect(
      page.getByText(/At the bottom of your dashboard, 6 × 4 cells\./),
    ).toBeVisible()
  })
})
