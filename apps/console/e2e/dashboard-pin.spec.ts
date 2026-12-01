import { encodePayload } from '@opendatahub/pin'
import { scan } from './axe.ts'
import { expect, test, type Page } from '@playwright/test'
import {
  links,
  placed,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  forgetDashboard,
  iamUrl,
  putDashboard,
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
  const drawer = (page: Page) =>
    page.getByRole('dialog', { name: 'Add a widget' })
  // The open drawer is modal, so the page behind it is hidden from the accessibility tree.
  const toolbar = (page: Page) =>
    page.getByRole('toolbar', { includeHidden: true })
  const save = async (page: Page) => {
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()
  }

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

  test('asks a signed-out person to sign in first, then opens the add drawer at the pinned widget, and adds it only on Add and Save', async ({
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

    // The same rail "Add widget" opens, on the dashboard in edit mode, with the pin in it.
    const rail = drawer(page)
    await expect(rail).toBeVisible()
    await expect(toolbar(page)).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await expect(
      rail.getByRole('heading', { name: 'Time series chart' }),
    ).toBeVisible()
    await expect(rail).toContainText('From Analytics.')
    await expect(rail.getByLabel('Title')).toHaveValue('Free places, Bolzano')
    await expect(
      rail
        .getByRole('group', { name: 'Live preview' })
        .locator('odh-timeseries-chart'),
    ).toBeVisible()
    await expect(rail).toContainText('P05 - Laurin')
    await expect(
      rail.getByText('Pin links are not verified: anyone can write one.'),
    ).toBeVisible()
    await shot(page, 'pin-drawer-1280', false)
    expect(
      await storedDashboard(page, await bearer),
      'nothing is added before confirming',
    ).toBeNull()

    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(rail).toBeHidden()
    await expect(page.getByText('Added to your dashboard.')).toBeVisible()
    await expect(toolbar(page)).toContainText('You have unsaved changes.')
    await expect(frame(page, 'Time series chart')).toBeVisible()
    expect(
      await storedDashboard(page, await bearer),
      'still nothing stored before Save',
    ).toBeNull()
    await save(page)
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

  test('pins a chart of the Databrowser with the series and the range it names', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await openSigned(page, links.databrowserChart)
    const rail = drawer(page)
    await expect(rail).toContainText('From Databrowser.')
    await expect(rail.getByLabel('Title')).toHaveValue(
      'Free places, two stations',
    )
    await expect(
      rail
        .getByRole('group', { name: 'Live preview' })
        .locator('odh-timeseries-chart svg path')
        .first(),
    ).toBeVisible()
    await expect(rail).toContainText(
      'P05 - Laurin, P06 - Lauben Parking Portici',
    )
    await expect(rail).toContainText('Last 24 hours')
    // The series take the place of the station type and stations of the form.
    await expect(rail.getByText('Station type')).toHaveCount(0)

    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await save(page)
    const stored = (await storedDashboard(page, await bearer))!
    const chart = stored.doc.widgets.find(
      (w) => w.pinned?.tool === 'databrowser',
    )!
    expect(chart.type).toBe('odh-timeseries-chart')
    expect(chart.pinned).toMatchObject({ tool: 'databrowser', kind: 'chart' })
    expect(chart.options).toMatchObject({
      title: 'Free places, two stations',
      period: '24h',
    })
    expect(chart.options.series).toHaveLength(2)
    await expect(
      frame(page, 'Time series chart')
        .locator('odh-timeseries-chart svg path')
        .first(),
    ).toBeVisible()
  })

  test('leaves the dashboard alone on Cancel and when the drawer is closed', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await openSigned(page, links.chart)
    const before = JSON.stringify(await storedDashboard(page, await bearer))
    await drawer(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(drawer(page)).toBeHidden()
    await expect(toolbar(page)).toHaveCount(0)
    await page.goto(links.chart)
    await expect(drawer(page)).toBeVisible()
    await drawer(page).getByRole('button', { name: 'Close' }).click()
    await expect(toolbar(page)).toHaveCount(0)
    expect(JSON.stringify(await storedDashboard(page, await bearer))).toBe(
      before,
    )
  })

  test('opens the drawer straight away in a new tab of a person Keycloak already knows, without the sign-in step', async ({
    page,
    context,
  }) => {
    await stubTimeseriesApi(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    // A new tab has no session of its own and no marker to resume from: Keycloak is asked silently.
    const tab = await context.newPage()
    await stubTimeseriesApi(tab)
    await tab.goto(links.chart)
    await expect(drawer(tab)).toBeVisible()
    await expect(drawer(tab)).toContainText('From Analytics.')
    await expect(
      tab.getByRole('heading', { name: 'Sign in to pin to your dashboard' }),
    ).toHaveCount(0)
    await tab.close()
  })

  test('pins a map of the catalogue from the catalogue API, one Databrowser table as one link widget, and warns about a copy', async ({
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
      drawer(page)
        .getByRole('group', { name: 'Live preview' })
        .locator('odh-map-view'),
    ).toBeVisible()
    await expect.poll(() => catalogRequests.length).toBeGreaterThan(0)
    expect(catalogRequests[0]).toContain('geospatial=true')
    await drawer(page).getByLabel('Title').fill('Parking sensors')
    await drawer(page).getByRole('button', { name: 'Add to dashboard' }).click()
    await save(page)

    await page.goto(links.table)
    const rail = drawer(page)
    await expect(rail).toContainText('From Databrowser.')
    await expect(rail).toContainText('tourism/Accommodation')
    await expect(rail).toContainText('eq(Active,true)')
    await expect(rail).toContainText(
      'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
    )
    const preview = rail.getByRole('group', { name: 'Live preview' })
    await expect(preview.getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname',
    )
    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await save(page)

    await page.goto(links.table)
    await expect(
      page.getByText('A widget like this is already on your dashboard.'),
    ).toBeVisible()
    await shot(page, 'pin-duplicate-1280', false)

    const types = (await storedDashboard(page, await bearer))!.doc.widgets.map(
      (w) => w.type,
    )
    expect(
      types.filter((type) => type === 'console.link'),
      'the pinned table once, the standard dashboard having no links',
    ).toHaveLength(1)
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
      'a chart whose range is no date',
      raw({
        v: '1',
        tool: 'databrowser',
        kind: 'chart',
        payload: encodePayload({
          range: { from: 'yesterday', to: 'today' },
          series: [
            {
              distribution: 'd.x',
              stationType: 'T',
              station: '1',
              dataType: 'free',
            },
          ],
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
    test(`explains ${name} inside the drawer and adds nothing`, async ({
      page,
    }) => {
      const writes: string[] = []
      page.on('request', (request) => {
        if (request.method() === 'PUT' && request.url().startsWith(iamUrl)) {
          writes.push(request.url())
        }
      })
      await openSigned(page, link)
      await expect(
        drawer(page).getByRole('alert').filter({ hasText: title }),
      ).toBeVisible()
      await expect(
        drawer(page).getByRole('button', { name: 'Add to dashboard' }),
      ).toHaveCount(0)
      await expect(
        drawer(page).getByRole('button', { name: 'Browse all widgets' }),
      ).toBeVisible()
      expect(writes).toEqual([])
      await shot(page, `pin-problem-${name.replaceAll(' ', '-')}-1280`, false)
    })
  }

  test('goes on to the catalogue from a problem', async ({ page }) => {
    await openSigned(
      page,
      raw({ v: '1', tool: 'evil', kind: 'chart', payload: encodePayload({}) }),
    )
    await drawer(page)
      .getByRole('button', { name: 'Browse all widgets' })
      .click()
    await expect(
      drawer(page).getByRole('heading', { level: 3 }).first(),
    ).toBeVisible()
    await expect(
      drawer(page)
        .getByRole('button', { name: /^Place .+ in the dashboard$/ })
        .first(),
    ).toBeVisible()
    await expect(toolbar(page)).toBeVisible()
  })

  test('explains values the widget could not take', async ({ page }) => {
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
      drawer(page).getByText(
        /were outside what the widget supports and were adjusted: Stations, Period/,
      ),
    ).toBeVisible()
  })

  test('stops a pin on a full dashboard and says why', async ({ page }) => {
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    const token = await bearer
    await putDashboard(
      page,
      token,
      Array.from({ length: 24 }, (_, index) =>
        placed(`w${index}`, 'console.tokens', {}, { x: 0, y: 0, w: 4, h: 3 }),
      ),
    )
    await page.goto(links.table)
    await expect(
      drawer(page).getByText(
        'Your dashboard already has the most widgets it can hold.',
      ),
    ).toBeVisible()
    await expect(
      drawer(page).getByRole('button', { name: 'Add to dashboard' }),
    ).toBeDisabled()
    await shot(page, 'pin-full-1280', false)
    await forgetDashboard(page, token)
  })

  test('says where the pin goes', async ({ page }) => {
    await stubTimeseriesApi(page)
    await openSigned(page, links.chart)
    await expect(
      drawer(page).getByText(
        /It goes at the bottom of your dashboard, 6 × 5 cells\./,
      ),
    ).toBeVisible()
  })

  test('has no accessibility violation in the pin drawer', async ({ page }) => {
    await stubTimeseriesApi(page)
    await openSigned(page, links.table)
    await expect(drawer(page)).toBeVisible()
    await scan(page, 'pin-drawer')
  })
})
