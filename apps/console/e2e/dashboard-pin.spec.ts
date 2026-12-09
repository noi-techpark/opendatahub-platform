import { MAX_PAYLOAD_CHARS, encodePayload } from '@opendatahub/pin'
import { scan } from './axe.ts'
import { expect, test, type Page } from '@playwright/test'
import {
  addRail,
  links,
  openAdvanced,
  overlap,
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
  // Wide enough for the rail to stand beside the dashboard, which keeps its wide layout.
  test.use({ viewport: { width: 1920, height: 1000 } })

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
  const toolbar = (page: Page) => page.getByRole('toolbar')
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
    `/pin#${new URLSearchParams(params)}`

  test('asks a signed-out person to sign in first, then puts the pin into the dashboard and the rail beside it, and adds it only on Add and Save', async ({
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

    // The rail of Add widget, not a drawer: the widget is already in the dashboard beside it.
    const rail = addRail(page)
    await expect(rail).toBeVisible()
    await expect(toolbar(page)).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await expect(
      rail.getByRole('heading', { name: 'Free places, Bolzano' }),
    ).toBeVisible()
    await expect(rail).toContainText('From Analytics · Chart')
    await expect(rail.getByLabel('Title')).toHaveValue('Free places, Bolzano')
    const chart = frame(page, 'Time series chart')
    await expect(chart.locator('odh-timeseries-chart')).toBeVisible()
    await expect(chart).toBeInViewport()
    expect(await overlap(chart, rail), 'beside the rail, not under it').toBe(
      false,
    )
    await expect(rail).not.toContainText('Pin links are not verified')
    await openAdvanced(rail)
    await expect(rail).toContainText('Stations')
    await expect(rail).toContainText('Grouped by')
    await expect(
      rail.getByText('Pin links are not verified: anyone can write one.'),
    ).toBeVisible()
    await shot(page, 'pin-rail-1280', false)
    expect(
      await storedDashboard(page, await bearer),
      'nothing is added before confirming',
    ).toBeNull()

    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(rail).toBeHidden()
    await expect(page.getByTestId('undo-toast')).toContainText(
      'added. Save the dashboard to keep it.',
    )
    await expect(toolbar(page)).toContainText('You have unsaved changes.')
    await expect(frame(page, 'Time series chart')).toBeVisible()
    expect(
      await storedDashboard(page, await bearer),
      'still nothing stored before Save',
    ).toBeNull()
    await save(page)
    const stored = await storedDashboard(page, await bearer)
    const saved = stored!.doc.widgets.find(
      (w) => w.type === 'odh-timeseries-chart',
    )!
    expect(saved.pinned).toMatchObject({ tool: 'analytics', kind: 'chart' })
    expect(saved.options).toMatchObject({
      title: 'Free places, Bolzano',
      stations: ['105', '106'],
    })
    expect(saved.options).not.toHaveProperty('apiBase')
    expect(
      stored!.doc.widgets.map((w) => w.type),
      'the standard dashboard is kept with the pin on it',
    ).toContain('console.sample.requests')
    await shot(page, 'pinned-1280')
  })

  test('pins a chart of the Databrowser with the series and the range it names', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await openSigned(page, links.databrowserChart)
    const rail = addRail(page)
    await expect(rail).toContainText('From Databrowser · Chart')
    await expect(rail.getByLabel('Title')).toHaveValue(
      'Free places, two stations',
    )
    await expect(
      frame(page, 'Time series chart')
        .locator('odh-timeseries-chart svg path')
        .first(),
    ).toBeVisible()
    await expect(rail).toContainText('Last 24 hours')
    // The series take the place of the station type and stations of the form.
    await expect(rail.getByText('Station type')).toHaveCount(0)
    await expect(rail).not.toContainText('P05 - Laurin')
    await openAdvanced(rail)
    await expect(rail).toContainText(
      'P05 - Laurin, P06 - Lauben Parking Portici',
    )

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

  test('leaves the dashboard alone on Cancel and when the rail is closed', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await openSigned(page, links.chart)
    const before = JSON.stringify(await storedDashboard(page, await bearer))
    await addRail(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(addRail(page)).toHaveCount(0)
    await expect(toolbar(page)).toHaveCount(0)
    await page.goto(links.chart)
    await expect(addRail(page)).toBeVisible()
    await addRail(page)
      .getByRole('button', { name: 'Close without adding' })
      .click()
    await expect(toolbar(page)).toHaveCount(0)
    expect(JSON.stringify(await storedDashboard(page, await bearer))).toBe(
      before,
    )
  })

  test('opens the rail straight away in a new tab of a person Keycloak already knows, without the sign-in step', async ({
    page,
    context,
  }) => {
    await stubTimeseriesApi(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    // A new tab holds no tokens: Keycloak is asked in a hidden frame before the page mounts.
    const tab = await context.newPage()
    await stubTimeseriesApi(tab)
    await tab.goto(links.chart)
    await expect(addRail(tab)).toBeVisible()
    await expect(addRail(tab)).toContainText('From Analytics · Chart')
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
      if (request.url().includes('/v1/collections?'))
        catalogRequests.push(request.url())
    })
    const bearer = captureBearer(page)
    await openSigned(page, links.map)
    await expect(
      page.locator('[data-widget-id] odh-map-view').last(),
    ).toBeVisible()
    await expect.poll(() => catalogRequests.length).toBeGreaterThan(0)
    expect(catalogRequests[0]).toContain('geospatial=true')
    await addRail(page).getByLabel('Title').fill('Parking sensors')
    await addRail(page)
      .getByRole('button', { name: 'Add to dashboard' })
      .click()
    await save(page)

    await page.goto(links.table)
    const rail = addRail(page)
    await expect(rail).toContainText('From Databrowser · Table view')
    // Basics holds no dataset, filter or address; Advanced holds all of them.
    await expect(rail).not.toContainText('tourism/Accommodation')
    await expect(rail).not.toContainText('eq(Active,true)')
    await expect(rail.getByLabel('Address')).toHaveCount(0)
    const address =
      'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id,Shortname&rawsort=-Shortname'
    await openAdvanced(rail)
    await expect(rail).toContainText('tourism/Accommodation')
    await expect(rail).toContainText('eq(Active,true)')
    await expect(rail).toContainText(address)
    await expect(rail.getByLabel('Address')).toHaveCount(0)
    await expect(
      page
        .locator('[data-widget-id]')
        .getByRole('link', { name: 'Open' })
        .last(),
    ).toHaveAttribute('href', address)
    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await save(page)

    await page.goto(links.table)
    await expect(
      page.getByText('A copy of this is already on your dashboard.'),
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
        payload: 'A'.repeat(MAX_PAYLOAD_CHARS + 1),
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
              dataset: 'd.x',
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
    test(`explains ${name} in the rail and adds nothing`, async ({ page }) => {
      const writes: string[] = []
      page.on('request', (request) => {
        if (request.method() === 'PUT' && request.url().startsWith(iamUrl)) {
          writes.push(request.url())
        }
      })
      await openSigned(page, link)
      await expect(
        addRail(page).getByRole('heading', { name: title }),
      ).toBeVisible()
      await expect(
        addRail(page).getByRole('button', { name: 'Add to dashboard' }),
      ).toHaveCount(0)
      await expect(
        addRail(page).getByRole('button', { name: 'Browse widgets' }),
      ).toBeVisible()
      await expect(
        addRail(page).getByRole('button', { name: 'Close', exact: true }),
        'in the header and at the foot',
      ).toHaveCount(2)
      expect(writes).toEqual([])
      await shot(page, `pin-problem-${name.replaceAll(' ', '-')}-1280`, false)
    })
  }

  test('goes on to the list of widgets from a problem', async ({ page }) => {
    await openSigned(
      page,
      raw({ v: '1', tool: 'evil', kind: 'chart', payload: encodePayload({}) }),
    )
    await addRail(page).getByRole('button', { name: 'Browse widgets' }).click()
    await expect(
      addRail(page).getByRole('heading', { name: 'Add a widget' }),
    ).toBeVisible()
    await expect(
      addRail(page)
        .getByRole('button', { name: /^Place .+ in the dashboard$/ })
        .first(),
    ).toBeVisible()
    await expect(toolbar(page)).toBeVisible()
  })

  test('explains values the widget could not take', async ({ page }) => {
    await stubTimeseriesApi(page)
    await openSigned(
      page,
      `/pin#${new URLSearchParams({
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
    await openAdvanced(addRail(page))
    await expect(addRail(page)).toContainText('Adjusted to fit')
    await expect(addRail(page)).toContainText('Stations, Period')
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
      addRail(page).getByText(
        'Your dashboard already has the most widgets it can hold.',
      ),
    ).toBeVisible()
    await expect(
      addRail(page).getByRole('button', { name: 'Add to dashboard' }),
    ).toHaveCount(0)
    await expect(
      addRail(page).getByRole('button', { name: 'Browse widgets' }),
    ).toHaveCount(0)
    await shot(page, 'pin-full-1280', false)
    await forgetDashboard(page, token)
  })

  test('puts the pin below the rest, in view and clear of the rail', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await openSigned(page, links.chart)
    const widgets = page.locator('[data-widget-id]')
    const last = widgets.last()
    await expect(last).toContainText('Free places, Bolzano')
    await expect(last).toBeInViewport()
    expect(await overlap(last, addRail(page))).toBe(false)
  })

  test('has no accessibility violation in the pin rail', async ({ page }) => {
    await stubTimeseriesApi(page)
    await openSigned(page, links.table)
    await expect(addRail(page)).toBeVisible()
    await scan(page, 'pin-rail')
  })
})
