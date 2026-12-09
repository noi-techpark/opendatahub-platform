import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'
import {
  addRail,
  laidOut,
  placed,
  stubBaseMap,
  standardFrames,
  standardTypes,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  forgetDashboard,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  storedDashboard,
  withLanguages,
} from './support.ts'

// One person, one dashboard: the specs share it, so they run one after the other, and the person
// is brought back to the standard dashboard around them.
const persona = 'user'

test.describe.configure({ mode: 'serial' })

test.describe('the customisable dashboard', () => {
  withLanguages(test, [persona, 'editor'])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  async function open(page: Page) {
    const bearer = captureBearer(page)
    await stubBaseMap(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    return bearer
  }

  const frame = (page: Page, name: string) =>
    page.getByRole('main').getByRole('region', { name, exact: true })
  const customise = (page: Page) =>
    page.getByRole('button', { name: 'Customise dashboard' }).click()
  const toolbar = (page: Page) => page.getByRole('toolbar')
  const save = async (page: Page) => {
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()
  }

  test('shows a new person the standard dashboard, the old overview as widgets, and stores nothing', async ({
    page,
  }) => {
    const bearer = await open(page)
    for (const name of standardFrames) {
      await expect(frame(page, name)).toBeVisible()
    }
    await expect(page.locator('[data-widget-id]')).toHaveCount(
      standardTypes.length,
    )
    for (const heading of ['My usage', 'My datasets', 'Discover']) {
      await expect(
        page
          .getByRole('main')
          .getByRole('heading', { level: 2, name: heading }),
      ).toBeVisible()
    }
    for (const name of ['Your access', 'Parking stations', 'Accommodation']) {
      await expect(frame(page, name)).toHaveCount(0)
    }
    await expect(
      page.getByText('This is the standard dashboard.'),
    ).toBeVisible()
    await expect(frame(page, 'My tools')).toHaveCount(0)
    expect(await storedDashboard(page, await bearer)).toBeNull()
    await shot(page, 'standard-1280')
  })

  test('customises: finds a widget in the catalogue, previews it, configures it and saves', async ({
    page,
  }) => {
    const requests = await stubTimeseriesApi(page)
    const bearer = await open(page)
    await customise(page)
    await expect(toolbar(page)).toContainText(
      'Editing the desktop layout. Nothing changed yet.',
    )
    await shot(page, 'edit-1280')

    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const drawer = addRail(page)
    await expect(drawer.locator('li h3')).toHaveCount(7)
    await expect(drawer.locator('li h3').first()).toHaveText('Section title')
    await shot(page, 'catalogue-1280', false)
    await drawer.getByRole('radio', { name: 'Layout' }).click()
    await expect(drawer.locator('li h3')).toHaveText(['Section title', 'Text'])
    await drawer.getByRole('radio', { name: 'Maps' }).click()
    await expect(drawer.locator('li h3')).toHaveCount(1)
    await drawer.getByRole('radio', { name: 'All' }).click()
    await drawer.getByLabel('Search widgets').fill('chart')
    await expect(drawer.locator('li h3')).toHaveText(['Time series chart'])
    await drawer
      .getByRole('button', { name: 'Place Time series chart in the dashboard' })
      .click()

    // The dashboard is the preview: the chart is in the grid at once, marked New, in view.
    const draft = page.locator('[data-widget-id]').filter({
      has: page.locator('odh-timeseries-chart'),
    })
    await expect(draft).toBeInViewport()
    await expect(draft.getByText('New', { exact: true })).toBeVisible()
    await shot(page, 'draft-1280', false)
    await drawer.getByRole('button', { name: 'Large' }).click()
    await drawer.getByLabel('Title').fill('Free places, Bolzano')
    await drawer
      .getByRole('searchbox', { name: 'Search stations' })
      .fill('piazza')
    await drawer
      .getByRole('button', { name: 'Add P03 - Piazza Walther' })
      .click()
    await expect(
      drawer.getByRole('list', { name: 'Chosen stations' }),
    ).toContainText('P03 - Piazza Walther')
    await shot(page, 'configure-1280')
    await drawer.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(
      page
        .getByTestId('undo-toast')
        .getByText(
          'Free places, Bolzano added. Save the dashboard to keep it.',
        ),
    ).toBeVisible()

    expect(
      requests.some((url) =>
        url.includes('scode.in.(%22105%22,%22106%22,%22103%22)'),
      ),
      'station codes are quoted, as the API needs',
    ).toBe(true)

    await save(page)
    const stored = await storedDashboard(page, await bearer)
    const chart = stored!.doc.widgets.find(
      (w) => w.type === 'odh-timeseries-chart',
    )!
    expect(chart.options).toMatchObject({
      title: 'Free places, Bolzano',
      stations: ['105', '106', '103'],
      period: '3d',
    })
    expect(
      chart.options,
      'an address only an embedder may set is never stored',
    ).not.toHaveProperty('apiBase')
    expect(stored!.version).toMatch(/^"\d+"$/)

    await page.reload()
    await expect(frame(page, 'Time series chart')).toBeVisible()
    await expect(page.getByText('This is the standard dashboard.')).toHaveCount(
      0,
    )
    await shot(page, 'saved-1280')
  })

  test('keeps the edit toolbar under the header while the page scrolls, never over it', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const token = await open(page)
    // The specs after this one go on from the dashboard the first one saved.
    const kept = await storedDashboard(page, await token)
    await putDashboard(page, await token, laidOut)
    try {
      await page.reload()
      await customise(page)
      const header = page.getByRole('banner')
      await expect(toolbar(page)).toBeVisible()
      for (const y of [200, 600, 100_000]) {
        await page.evaluate((top) => window.scrollTo(0, top), y)
        await page.waitForTimeout(150)
        const bar = (await toolbar(page).boundingBox())!
        const head = (await header.boundingBox())!
        expect(
          bar.y,
          `scrolled to ${y}: the toolbar is not over the header`,
        ).toBeGreaterThanOrEqual(head.y + head.height - 1)
        expect(bar.y, 'and it stays in view').toBeLessThan(head.height + 2)
      }
      await toolbar(page).getByRole('button', { name: 'Cancel' }).click()
    } finally {
      if (kept) await putDashboard(page, await token, kept.doc.widgets)
      else await forgetDashboard(page, await token)
    }
  })

  test('moves a widget from the keyboard, says where it is, and undoes it', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await open(page)
    await customise(page)
    const handle = page.getByRole('button', { name: 'Move or resize Tokens' })
    const spoken = frame(page, 'Tokens').getByRole('status')
    // Where the widget is, as a screen reader hears it: the grid's cells, not pixels.
    const position = async () => {
      await handle.focus()
      await page.keyboard.press('Enter')
      const text = await spoken.innerText()
      await page.keyboard.press('Escape')
      return text
    }
    const start = await position()
    expect(start).toMatch(/^Column \d+ of 12, row \d+, 4 wide, 4 high\.$/)

    await handle.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    await expect(spoken).not.toHaveText(start)
    await page.keyboard.press('Shift+ArrowLeft')
    await expect(spoken).toContainText('3 wide')
    await page.keyboard.press('Escape')
    await expect(spoken).toContainText('Dropped.')
    await expect(toolbar(page)).toContainText('You have unsaved changes.')

    await toolbar(page).getByRole('button', { name: 'Undo' }).click()
    await toolbar(page).getByRole('button', { name: 'Undo' }).click()
    expect(await position()).toBe(start)
    await expect(toolbar(page)).toContainText('Nothing changed yet.')
  })

  test('moves and resizes a widget with the pointer', async ({ page }) => {
    await stubTimeseriesApi(page)
    await open(page)
    await customise(page)
    const target = frame(page, 'Tokens')
    const before = (await target.boundingBox())!
    const handle = page.getByRole('button', { name: 'Move or resize Tokens' })
    const grip = (await handle.boundingBox())!
    // Drag towards the side of the grid that has room, wherever the standard layout put it.
    const width = page.viewportSize()!.width
    const towards = before.x + before.width / 2 > width / 2 ? -1 : 1
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(grip.x + towards * 200, grip.y + 10, { steps: 8 })
    await page.mouse.move(grip.x + towards * 420, grip.y + 10, { steps: 8 })
    await page.mouse.up()
    await expect
      .poll(async () => towards * ((await target.boundingBox())!.x - before.x))
      .toBeGreaterThan(150)
    await expect(toolbar(page)).toContainText('You have unsaved changes.')
  })

  test('keeps the layout and never overlaps widgets when the width changes or editing starts at a breakpoint edge', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const frames = () =>
      page.getByRole('main').locator('.vgl-item:has(section)')
    const intersecting = async () => {
      const boxes = await frames().evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect()),
      )
      const pairs: number[][] = []
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b, j) => {
          const apart =
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          if (!apart) pairs.push([i, i + 1 + j])
        }),
      )
      return pairs
    }
    const breakpoint = () =>
      page.locator('[data-breakpoint]').first().getAttribute('data-breakpoint')

    // 1244 px leaves the grid 900 px wide in view mode, the edge of the wide layout.
    await page.setViewportSize({ width: 1244, height: 900 })
    await open(page)
    await expect(frame(page, 'Tokens')).toBeVisible()
    const before = await breakpoint()
    await customise(page)
    await expect(toolbar(page)).toBeVisible()
    await expect
      .poll(breakpoint, 'editing does not change the layout')
      .toBe(before)
    await expect.poll(intersecting).toEqual([])

    for (const width of [1100, 900, 1280, 1244]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(intersecting, `width ${width}`).toEqual([])
      await expect(frames().first()).toBeVisible()
      const widths = await frames().evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().width),
      )
      expect(
        Math.min(...widths),
        `no frame collapsed at ${width}`,
      ).toBeGreaterThan(100)
    }
  })

  test('asks before leaving with unsaved changes', async ({ page }) => {
    await stubTimeseriesApi(page)
    await open(page)
    await customise(page)
    await page.getByRole('button', { name: 'Remove Tokens' }).click()
    await page
      .getByRole('link', { name: 'Credentials & tokens' })
      .first()
      .click()
    const dialog = page.getByRole('dialog', { name: 'Leave without saving?' })
    await expect(dialog).toBeVisible()
    await shot(page, 'leave-1280', false)
    await dialog.getByRole('button', { name: 'Keep editing' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(toolbar(page)).toBeVisible()
    await page
      .getByRole('link', { name: 'Credentials & tokens' })
      .first()
      .click()
    await page
      .getByRole('dialog', { name: 'Leave without saving?' })
      .getByRole('button', { name: 'Leave' })
      .click()
    await expect(page).toHaveURL(/\/credentials$/)
  })

  test('resets to the standard dashboard behind a confirmation, and Cancel keeps what was saved', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await open(page)
    await customise(page)
    await toolbar(page)
      .getByRole('button', { name: 'Reset to default' })
      .click()
    const dialog = page.getByRole('dialog', {
      name: 'Reset to the standard dashboard?',
    })
    await shot(page, 'reset-1280', false)
    await dialog.getByRole('button', { name: 'Reset' }).click()
    await expect(frame(page, 'Time series chart')).toHaveCount(0)
    await toolbar(page).getByRole('button', { name: 'Undo' }).click()
    await expect(frame(page, 'Time series chart')).toBeVisible()
    await toolbar(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(frame(page, 'Time series chart')).toBeVisible()
  })

  test('shows an empty dashboard as empty, with a way to start again', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = await open(page)
    await putDashboard(page, await bearer, [
      placed(
        'requests',
        'console.sample.requests',
        {},
        { x: 0, y: 0, w: 4, h: 2 },
      ),
      placed('tokens', 'console.tokens', {}, { x: 4, y: 0, w: 4, h: 3 }),
      placed(
        'chart',
        'odh-timeseries-chart',
        { stationType: 'ParkingStation', stations: ['105'], dataType: 'free' },
        { x: 0, y: 3, w: 6, h: 4 },
      ),
    ])
    await page.reload()
    await customise(page)
    for (const name of ['My API requests', 'Tokens', 'Time series chart']) {
      await page.getByRole('button', { name: `Remove ${name}` }).click()
    }
    await save(page)
    await expect(page.getByText('Your dashboard is empty.')).toBeVisible()
    await shot(page, 'empty-1280')
    expect((await storedDashboard(page, await bearer))!.doc.widgets).toEqual([])
    await page.reload()
    await expect(page.getByText('Your dashboard is empty.')).toBeVisible()
    await page
      .getByRole('button', { name: 'Start from the standard dashboard' })
      .click()
    await expect(frame(page, 'My API requests')).toBeVisible()
    await toolbar(page).getByRole('button', { name: 'Cancel' }).click()
    await forgetDashboard(page, await bearer)
  })

  test('refuses a save over a newer one and offers to reload or to keep the changes', async ({
    page,
    context,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = await open(page)
    // Three widgets, so that each tab can remove its own in both rounds.
    await putDashboard(page, await bearer, [
      placed(
        'requests',
        'console.sample.requests',
        {},
        { x: 0, y: 0, w: 4, h: 2 },
      ),
      placed('tokens', 'console.tokens', {}, { x: 4, y: 0, w: 4, h: 3 }),
      placed(
        'charging',
        'console.link',
        {
          title: 'Charging',
          label: 'Charging stations',
          url: 'http://databrowser.localhost:8800/dataset/table/mobility/EChargingStation',
        },
        { x: 0, y: 3, w: 4, h: 3 },
      ),
    ])
    await page.reload()
    await customise(page)
    await page.getByRole('button', { name: 'Remove Tokens' }).click()

    const other = await context.newPage()
    await stubBaseMap(other)
    await other.goto('/')
    await expect(frame(other, 'Tokens')).toBeVisible()
    await customise(other)
    await other.getByRole('button', { name: 'Remove Charging' }).click()
    await save(other)

    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    const notice = page.getByText('This dashboard changed somewhere else')
    await expect(notice).toBeVisible()
    await shot(page, 'conflict-1280')
    await page.getByRole('button', { name: 'Reload saved dashboard' }).click()
    await expect(frame(page, 'Charging')).toHaveCount(0)
    await expect(frame(page, 'Tokens')).toBeVisible()

    await customise(page)
    await page.getByRole('button', { name: 'Remove Tokens' }).click()
    await other.reload()
    await customise(other)
    await other.getByRole('button', { name: 'Remove My API requests' }).click()
    await save(other)
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await page.getByRole('button', { name: 'Keep my changes' }).click()
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()
    await expect(frame(page, 'Tokens')).toHaveCount(0)
    await expect(frame(page, 'My API requests')).toBeVisible()
    await other.close()
  })

  test('keeps the draft when the save fails and saves on Try again', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = await open(page)
    await forgetDashboard(page, await bearer)
    await page.reload()
    await customise(page)
    await page.getByRole('button', { name: 'Remove Tokens' }).click()
    let fail = true
    await page.route('**/v1/me/data/console.dashboard', (route) => {
      if (fail && route.request().method() === 'PUT') {
        return route.fulfill({ status: 500, body: '{}' })
      }
      return route.continue()
    })
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByText(
        'The dashboard could not be saved. Your changes are still here.',
      ),
    ).toBeVisible()
    await shot(page, 'save-error-1280')
    await expect(toolbar(page)).toContainText('You have unsaved changes.')
    fail = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()
    expect(
      (await storedDashboard(page, await bearer))!.doc.widgets.map(
        (w) => w.type,
      ),
    ).toEqual(standardTypes.filter((type) => type !== 'console.tokens'))
  })

  test('shows one failed widget in its own frame and keeps the rest of the dashboard', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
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
    await stubBaseMap(page)
    await page.route('**/widgets/odh-timeseries-chart@*.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: 'console.log("not the file the catalogue pins")',
      }),
    )
    await page.reload()
    const failed = frame(page, 'Time series chart')
    await expect(failed.getByRole('alert')).toContainText(
      'This widget could not be loaded',
    )
    await shot(page, 'widget-failure-1280')
    await expect(frame(page, 'My API requests')).toBeVisible()
    await page.unroute('**/widgets/odh-timeseries-chart@*.js')
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(failed.locator('odh-timeseries-chart')).toBeVisible()
    await forgetDashboard(page, await bearer)
  })

  test('keeps a widget the catalogue no longer lists, and says so', async ({
    page,
  }) => {
    const bearer = await open(page)
    const token = await bearer
    const cell = { x: 0, y: 0, w: 4, h: 3 }
    const put = await page.request.put(
      'http://account.localhost:8800/v1/me/data/console.dashboard',
      {
        headers: { Authorization: token },
        data: {
          schema: 1,
          updatedAt: new Date().toISOString(),
          custom: [],
          widgets: [
            {
              id: 'gone',
              type: 'odh-removed-widget',
              options: { keep: 'me' },
              layout: {
                lg: cell,
                md: { ...cell, w: 3 },
                xs: { ...cell, w: 1 },
              },
            },
            {
              id: 'tokens',
              type: 'console.tokens',
              options: {},
              layout: {
                lg: { x: 4, y: 0, w: 4, h: 3 },
                md: { x: 3, y: 0, w: 3, h: 3 },
                xs: { x: 1, y: 0, w: 1, h: 3 },
              },
            },
          ],
        },
      },
    )
    expect(put.ok()).toBe(true)
    await page.reload()
    await expect(
      page.getByText('This widget is no longer available.'),
    ).toBeVisible()
    await expect(frame(page, 'Tokens')).toBeVisible()
    await shot(page, 'widget-gone-1280')
    await forgetDashboard(page, token)
  })

  test('shows a dashboard of another schema read-only, and offers to start again from one that is damaged', async ({
    page,
  }) => {
    const bearer = await open(page)
    const token = await bearer
    const dashboard =
      'http://account.localhost:8800/v1/me/data/console.dashboard'
    const put = (data: unknown) =>
      page.request.put(dashboard, { headers: { Authorization: token }, data })

    expect((await put({ schema: 9, widgets: [] })).ok()).toBe(true)
    await page.reload()
    await expect(
      page.getByText('made by a newer version of the console'),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Start from the standard dashboard' }),
    ).toHaveCount(0)
    await shot(page, 'unsupported-1280')
    expect((await storedDashboard(page, token))!.doc).toMatchObject({
      schema: 9,
    })

    expect((await put({ schema: 1, widgets: 'damaged' })).ok()).toBe(true)
    await page.reload()
    await expect(
      page.getByText('Your saved dashboard cannot be read'),
    ).toBeVisible()
    await shot(page, 'unreadable-1280')
    await page
      .getByRole('button', { name: 'Start from the standard dashboard' })
      .click()
    await expect(frame(page, 'My API requests')).toBeVisible()
    await save(page)
    expect((await storedDashboard(page, token))!.doc.widgets).not.toHaveLength(
      0,
    )
    await forgetDashboard(page, token)
  })

  test('has no accessibility violation in view, edit and catalogue', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await open(page)
    await scan(page, 'dashboard')
    await customise(page)
    await scan(page, 'dashboard-edit')
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    await expect(addRail(page)).toBeVisible()
    await scan(page, 'dashboard-catalogue')
    await addRail(page)
      .getByRole('button', { name: 'Place Text in the dashboard' })
      .click()
    await scan(page, 'dashboard-draft')
  })
})
