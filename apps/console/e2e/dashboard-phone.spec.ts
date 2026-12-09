import { expect, test, type Page } from '@playwright/test'
import {
  addRail,
  laidOut,
  links,
  openAdvanced,
  inFreeView,
  placed,
  railBar,
  scrollers,
  standardTypes,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  forgetDashboard,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  signInAtKeycloak,
  storedDashboard,
  withLanguages,
} from './support.ts'

// The phone project: 375 px wide. Nothing here may need a drag.
const persona = 'pipeline-operator'

test.describe.configure({ mode: 'serial' })

test.describe('the dashboard on a phone', () => {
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

  async function open(page: Page) {
    await stubTimeseriesApi(page)
    await stubBaseMap(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    return bearer
  }

  const noSideScroll = async (page: Page) =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)

  test('stacks the standard dashboard in two columns: the four figures and the links in halves, the rest full width', async ({
    page,
  }) => {
    await open(page)
    await expect(frame(page, 'My API requests')).toBeVisible()
    // The grid animates into place, so positions are read once they settle.
    const width = async (name: string) =>
      Math.round((await frame(page, name).boundingBox())!.width)
    await expect.poll(async () => (await width('Tokens')) > 300).toBe(true)
    await expect
      .poll(async () => (await width('My API requests')) * 2)
      .toBeLessThan((await width('Tokens')) + 20)
    expect(await width('Rate limit today')).toBe(await width('My API requests'))
    expect(await width('My requests per day')).toBe(await width('Tokens'))
    await noSideScroll(page)
    await shot(page, 'standard-375')
  })

  test('edits with a list: move up and down, half or full width, configure, remove, then saves', async ({
    page,
  }) => {
    const bearer = await open(page)
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    const list = page.getByRole('list', { name: 'Widgets on your dashboard' })
    await expect(list).toBeVisible()
    await expect(page.getByRole('toolbar')).toContainText(
      'Editing the phone layout. Nothing changed yet. Your desktop layout is not changed.',
    )
    await noSideScroll(page)
    await shot(page, 'edit-375')

    const names = async () =>
      (await list.locator('li p.font-semibold').allInnerTexts()).map((n) =>
        n.trim(),
      )
    const first = (await names())[0]
    await page.getByRole('button', { name: `Move ${first} down` }).click()
    expect((await names())[1]).toBe(first)
    await expect(
      page.getByRole('status').filter({ hasText: 'moved to position 2' }),
    ).toHaveCount(1)

    await page.getByRole('button', { name: 'Full' }).first().click()
    await page.getByRole('button', { name: 'Remove Tokens' }).click()
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()

    const stored = (await storedDashboard(page, await bearer))!
    expect(
      stored.doc.custom,
      'only the phone layout was arranged by hand',
    ).toEqual(['xs'])
    expect(stored.doc.widgets.map((w) => w.type).sort()).toEqual(
      standardTypes.filter((type) => type !== 'console.tokens').sort(),
    )
    await page.reload()
    await expect(frame(page, 'Tokens')).toHaveCount(0)
    await noSideScroll(page)
  })

  test('adds a widget from a sheet over the lower part, the new widget in view above it on a long dashboard', async ({
    page,
  }) => {
    const bearer = await open(page)
    await putDashboard(page, await bearer, laidOut)
    await page.reload()
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const sheet = addRail(page)
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveAttribute('data-side', 'sheet')
    await noSideScroll(page)
    await shot(page, 'catalogue-375', false)
    await sheet
      .getByRole('button', { name: 'Place Link in the dashboard' })
      .click()
    await sheet.getByLabel('Title').fill('Tables')
    await noSideScroll(page)
    const draft = page.locator('[data-widget-id]').filter({ hasText: 'Tables' })
    await expect
      .poll(
        () => inFreeView(page, draft, sheet),
        'the new widget is scrolled into the part the sheet leaves free',
      )
      .toBe(true)
    expect(
      (await scrollers(page)).filter(
        (name) => !name.includes('add-widget-rail'),
      ),
      'only the sheet scrolls',
    ).toEqual([])
    await shot(page, 'draft-375', false)
    await openAdvanced(sheet)
    await sheet.getByLabel('Button label').fill('Open the tables')
    await sheet.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(page.getByRole('toolbar')).toContainText(
      'You have unsaved changes.',
    )
    await expect(page.getByTestId('undo-toast')).toBeVisible()
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Cancel' })
      .click()
  })

  test('folds the sheet into a bar that keeps Add to dashboard, with the widget in view above it', async ({
    page,
  }) => {
    const bearer = await open(page)
    await putDashboard(page, await bearer, laidOut)
    await page.reload()
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const sheet = addRail(page)
    await sheet
      .getByRole('button', { name: 'Place Link in the dashboard' })
      .click()
    await sheet.getByRole('button', { name: /Minimize/ }).click()
    const bar = railBar(page)
    await expect(
      bar.getByRole('button', { name: 'Add to dashboard' }),
    ).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'bar-375', false)
    await bar.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(addRail(page)).toHaveCount(0)
    await expect(page.getByTestId('undo-toast')).toBeVisible()
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Cancel' })
      .click()
  })

  test('shows the pin sign-in, the pin sheet and its problems without sideways scrolling', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
    })
    try {
      const page = await context.newPage()
      await stubTimeseriesApi(page)
      await page.goto(links.chart)
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: 'Sign in to pin to your dashboard',
        }),
      ).toBeVisible()
      await noSideScroll(page)
      await shot(page, 'pin-signed-out-375')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await signInAtKeycloak(page, persona)
      const sheet = addRail(page)
      await expect(sheet).toContainText('From Analytics · Chart')
      await noSideScroll(page)
      await shot(page, 'pin-sheet-375', false)
      await page.goto('/pin?v=2&tool=analytics&kind=chart&payload=e30')
      await expect(sheet.getByRole('heading')).toContainText(
        'newer or older version',
      )
      await noSideScroll(page)
      await shot(page, 'pin-invalid-375', false)
    } finally {
      await context.close()
    }
  })

  test('lays out the dashboard in two columns on a phone: sections full width, link buttons side by side', async ({
    page,
  }) => {
    const bearer = await open(page)
    await putDashboard(page, await bearer, laidOut)
    await page.reload()
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 2, name: 'Mobility in Bolzano' }),
    ).toBeVisible()
    await noSideScroll(page)
    const width = async (name: string) =>
      Math.round(
        (await main.getByRole('region', { name, exact: true }).boundingBox())!
          .width,
      )
    expect(
      await width('Stays'),
      'a link is half the width of a phone',
    ).toBeLessThan(200)
    await shot(page, 'laid-out-375')
    await forgetDashboard(page, await bearer)
  })

  test('shows the empty, failed, conflicting and unreadable states on a phone without sideways scrolling', async ({
    page,
    context,
  }) => {
    const bearer = await open(page)
    const token = await bearer
    const dashboard =
      'http://account.localhost:8800/v1/me/data/console.dashboard'
    await forgetDashboard(page, token)

    // A widget that fails to load keeps the rest of the page.
    await putDashboard(page, token, [
      placed(
        'requests',
        'console.sample.requests',
        {},
        { x: 0, y: 0, w: 4, h: 2 },
      ),
      placed(
        'chart',
        'odh-timeseries-chart',
        { stationType: 'ParkingStation', stations: ['105'], dataType: 'free' },
        { x: 0, y: 3, w: 6, h: 4 },
      ),
    ])
    await page.route('**/widgets/odh-timeseries-chart@*.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: 'console.log("not the pinned file")',
      }),
    )
    await page.reload()
    await expect(
      frame(page, 'Time series chart').getByRole('alert'),
    ).toContainText('This widget could not be loaded')
    await noSideScroll(page)
    await shot(page, 'widget-failure-375')
    await page.unroute('**/widgets/odh-timeseries-chart@*.js')
    await forgetDashboard(page, token)

    // A failed save keeps the draft.
    await page.reload()
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await page.getByRole('button', { name: 'Remove Tokens' }).click()
    await page.route('**/v1/me/data/console.dashboard', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 500, body: '{}' })
        : route.continue(),
    )
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(
      page.getByText('The dashboard could not be saved.'),
    ).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'save-error-375')
    await page.unroute('**/v1/me/data/console.dashboard')

    // Another tab saves first: a conflict.
    const other = await context.newPage()
    await other.goto('/')
    await expect(frame(other, 'My API requests')).toBeVisible()
    await other.getByRole('button', { name: 'Customise dashboard' }).click()
    await other.getByRole('button', { name: 'Remove My API requests' }).click()
    await other
      .getByRole('toolbar')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(other.getByText('Dashboard saved.')).toBeVisible()
    await other.close()
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Save' })
      .click()
    await expect(
      page.getByText('This dashboard changed somewhere else'),
    ).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'conflict-375')
    await page.getByRole('button', { name: 'Reload saved dashboard' }).click()

    // A document of another schema is not overwritten by accident.
    await page.request.put(dashboard, {
      headers: { Authorization: token },
      data: { schema: 1, widgets: 'damaged' },
    })
    await page.reload()
    await expect(
      page.getByText('Your saved dashboard cannot be read'),
    ).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'unreadable-375')

    // An empty dashboard is empty, not the standard one.
    await page.request.put(dashboard, {
      headers: { Authorization: token },
      data: {
        schema: 1,
        updatedAt: new Date().toISOString(),
        custom: [],
        widgets: [],
      },
    })
    await page.reload()
    await expect(page.getByText('Your dashboard is empty.')).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'empty-375')

    // A widget the catalogue no longer lists.
    await page.request.put(dashboard, {
      headers: { Authorization: token },
      data: {
        schema: 1,
        updatedAt: new Date().toISOString(),
        custom: [],
        widgets: [
          {
            id: 'gone',
            type: 'odh-removed-widget',
            options: {},
            layout: {
              lg: { x: 0, y: 0, w: 4, h: 3 },
              md: { x: 0, y: 0, w: 3, h: 3 },
              xs: { x: 0, y: 0, w: 2, h: 3 },
            },
          },
        ],
      },
    })
    await page.reload()
    await expect(
      page.getByText('This widget is no longer available.'),
    ).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'widget-gone-375')
    await forgetDashboard(page, token)
  })
})
