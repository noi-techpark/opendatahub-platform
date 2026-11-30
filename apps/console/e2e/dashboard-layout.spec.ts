import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'
import {
  laidOut,
  placed,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  iamUrl,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  storedDashboard,
  withLanguages,
} from './support.ts'

// The layout widgets, the Databrowser link and the whole-card selection of the catalogue. One
// person, one dashboard; the config runs one spec at a time.
const persona = 'user'

test.describe('laying out the dashboard', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  const main = (page: Page) => page.getByRole('main')
  const toolbar = (page: Page) => page.getByRole('toolbar')

  /** Opens the dashboard with an empty saved one, so what a spec adds is all there is. */
  async function openEmpty(page: Page) {
    await stubTimeseriesApi(page)
    await stubBaseMap(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    const token = await bearer
    await putDashboard(page, token)
    await page.reload()
    await expect(page.getByText('Your dashboard is empty.')).toBeVisible()
    return token
  }

  async function save(page: Page) {
    await toolbar(page).getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Dashboard saved.')).toBeVisible()
  }

  /** Adds a widget from the catalogue and returns the options drawer that opens after it. */
  async function add(page: Page, title: string) {
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Add a widget' })
    await drawer
      .getByRole('button', { name: `Preview and add ${title}` })
      .click()
    await drawer.getByRole('button', { name: 'Add to dashboard' }).click()
    const configure = page.getByRole('dialog', { name: `Configure ${title}` })
    await expect(configure).toBeVisible()
    return configure
  }

  test('selects a widget by clicking anywhere on its card, not only on a small button', async ({
    page,
  }) => {
    await openEmpty(page)
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Add a widget' })
    for (const title of [
      'Map with dataset rail',
      'Time series chart',
      'Text',
    ]) {
      const card = drawer.locator('article').filter({ hasText: title })
      const box = (await card.boundingBox())!
      // The bottom right corner of the card: nothing there but the card.
      await card.click({ position: { x: box.width - 6, y: box.height - 6 } })
      await expect(drawer.getByRole('group', { name: 'Preview' })).toBeVisible()
      await expect(drawer.getByRole('heading', { name: title })).toBeVisible()
      await drawer.getByRole('button', { name: 'All widgets' }).click()
    }
  })

  test('selects a widget from the keyboard', async ({ page }) => {
    await openEmpty(page)
    await page.getByRole('button', { name: 'Add widget' }).first().click()
    const drawer = page.getByRole('dialog', { name: 'Add a widget' })
    const first = drawer
      .getByRole('button', { name: /^Preview and add / })
      .first()
    await first.focus()
    await page.keyboard.press('Enter')
    await expect(drawer.getByRole('group', { name: 'Preview' })).toBeVisible()
  })

  test('lays out a dashboard with a section title, a text and a link, as text and with limits', async ({
    page,
  }) => {
    const token = await openEmpty(page)
    const heading = await add(page, 'Section title')
    await expect(heading.getByLabel('Title')).toHaveAttribute('maxlength', '80')
    await expect(heading.getByLabel('Description')).toHaveAttribute(
      'maxlength',
      '240',
    )
    await heading.getByLabel('Title').fill('Parking in Bolzano')
    await heading
      .getByLabel('Description')
      .fill('Free places, updated every few minutes.')
    await heading.getByRole('button', { name: 'Apply' }).click()

    const text = await add(page, 'Text')
    await expect(text.getByLabel('Text')).toHaveAttribute('maxlength', '600')
    await text
      .getByLabel('Text')
      .fill('<b>Not bold</b> <img src=x onerror=alert(1)>')
    await text.getByRole('button', { name: 'Apply' }).click()

    const link = await add(page, 'Link')
    await expect(link.getByLabel('Button label')).toHaveAttribute(
      'maxlength',
      '40',
    )
    await expect(link.getByLabel('Address')).toHaveAttribute(
      'maxlength',
      '2048',
    )
    await link.getByLabel('Title').fill('Stays')
    await link
      .getByLabel('Description')
      .fill('Hotels and guesthouses in Merano.')
    await link.getByLabel('Button label').fill('Hotels in Merano')
    await link
      .getByLabel('Address')
      .fill(
        'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&rawsort=-Shortname',
      )
    await link.getByRole('button', { name: 'Apply' }).click()
    await shot(page, 'layout-edit-1280')

    await save(page)
    const stored = (await storedDashboard(page, token))!.doc.widgets
    expect(stored.map((w) => w.type)).toEqual([
      'console.section-title',
      'console.text',
      'console.link',
    ])
    expect(stored[0]!.options).toMatchObject({
      title: 'Parking in Bolzano',
      description: 'Free places, updated every few minutes.',
    })
    expect(stored[2]!.options).toEqual({
      title: 'Stays',
      description: 'Hotels and guesthouses in Merano.',
      label: 'Hotels in Merano',
      url: 'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&rawsort=-Shortname',
    })

    await page.reload()
    const view = main(page)
    await expect(
      view.getByRole('heading', { level: 2, name: 'Parking in Bolzano' }),
    ).toBeVisible()
    await expect(
      view.getByText('Free places, updated every few minutes.'),
    ).toBeVisible()
    await expect(
      view.getByText('<b>Not bold</b> <img src=x onerror=alert(1)>'),
      'what is typed is shown as text, never read as markup',
    ).toBeVisible()
    await expect(view.locator('b, img')).toHaveCount(0)
    const tile = view.getByRole('region', { name: 'Stays', exact: true })
    await expect(
      tile.getByRole('heading', { level: 3, name: 'Stays' }),
      'a link has the title bar of the other widgets',
    ).toBeVisible()
    await expect(
      tile.getByText('Hotels and guesthouses in Merano.'),
    ).toBeVisible()
    const button = tile.getByRole('link', { name: /Hotels in Merano/ })
    await expect(button).toHaveAttribute(
      'href',
      'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&rawsort=-Shortname',
    )
    await expect(button).toHaveAttribute('target', '_blank')
    await expect(button).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test('shows a link without a description as a title and a button, with no placeholder', async ({
    page,
  }) => {
    const token = await openEmpty(page)
    await putDashboard(page, token, [
      placed(
        'l',
        'console.link',
        {
          title: 'Support',
          label: 'Write to us',
          url: 'mailto:help@opendatahub.com',
        },
        { x: 0, y: 0, w: 4, h: 3 },
      ),
    ])
    await page.reload()
    const tile = main(page).getByRole('region', {
      name: 'Support',
      exact: true,
    })
    const mail = tile.getByRole('link', { name: 'Write to us' })
    await expect(mail).toHaveAttribute('href', 'mailto:help@opendatahub.com')
    await expect(
      mail,
      'a mail address opens the mail program, not a new tab',
    ).not.toHaveAttribute('target', '_blank')
    await expect(
      tile.locator('p:not([role="status"])'),
      'only where the link leads, no description and no placeholder',
    ).toHaveText(['help@opendatahub.com'])
  })

  test('sizes a section title full width and one or two rows high, and keeps it out of the way of a screen reader', async ({
    page,
  }) => {
    await openEmpty(page)
    const heading = await add(page, 'Section title')
    await heading.getByRole('button', { name: 'Apply' }).click()
    const handle = page.getByRole('button', {
      name: /^Move or resize Section title: New section/,
    })
    const spoken = page
      .getByRole('group', { name: /^Section title:/ })
      .getByRole('status')
    await handle.focus()
    await page.keyboard.press('Enter')
    await expect(spoken).toHaveText(/12 wide, 1 high/)
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    await expect(spoken).toHaveText(/12 wide, 2 high/)
    await page.keyboard.press('Escape')
  })

  test('reads a dashboard saved with the old Databrowser links widget as one link widget per button, and changes nothing until Save', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    const token = await bearer
    const response = await page.request.put(
      `${iamUrl}/v1/me/data/console.dashboard`,
      {
        headers: { Authorization: token },
        data: {
          schema: 1,
          updatedAt: new Date().toISOString(),
          custom: [],
          widgets: [
            placed('tools', 'console.tools', {}, { x: 0, y: 0, w: 8, h: 3 }),
            placed(
              'shortcuts',
              'odh-databrowser-links',
              {
                title: 'Databrowser',
                buttons: [
                  {
                    label: 'Parking stations',
                    dataset: 'mobility/ParkingStation',
                  },
                  {
                    label: 'Hotels',
                    dataset: 'tourism/Accommodation',
                    filters: [
                      { field: 'Active', operator: 'eq', value: 'true' },
                    ],
                  },
                ],
              },
              { x: 0, y: 3, w: 8, h: 3 },
            ),
          ],
        },
      },
    )
    expect(response.ok()).toBe(true)
    await page.reload()
    const view = main(page)
    const parking = view.getByRole('region', {
      name: 'Parking stations',
      exact: true,
    })
    const hotels = view.getByRole('region', { name: 'Hotels', exact: true })
    await expect(parking.getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      /mobility\/ParkingStation$/,
    )
    await expect(hotels.getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      /tourism\/Accommodation\?rawfilter=eq\(Active,true\)$/,
    )
    const [first, second] = await Promise.all([
      parking.boundingBox(),
      hotels.boundingBox(),
    ])
    expect(
      first!.y,
      'the links keep the old widget’s place, side by side',
    ).toBeCloseTo(second!.y, -1)
    expect(
      (await storedDashboard(page, token))!.doc.widgets.map((w) => w.type),
      'nothing is written by reading',
    ).toEqual(['console.tools', 'odh-databrowser-links'])

    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await save(page)
    const migrated = (await storedDashboard(page, token))!.doc.widgets
    expect(migrated.map((w) => w.type)).toEqual([
      'console.tools',
      'console.link',
      'console.link',
    ])
    expect(migrated[1]!.options).toMatchObject({
      title: 'Parking stations',
      url: expect.stringMatching(/\/dataset\/table\/mobility\/ParkingStation$/),
    })
  })

  test('has no accessibility violation with the layout widgets, in view and in edit mode', async ({
    page,
  }) => {
    const token = await openEmpty(page)
    await putDashboard(page, token, [
      placed(
        'h',
        'console.section-title',
        { title: 'Parking', description: 'Free places in Bolzano.' },
        { x: 0, y: 0, w: 12, h: 2 },
      ),
      placed(
        't',
        'console.text',
        { text: 'Figures for the last hour can still change.' },
        { x: 0, y: 2, w: 6, h: 2 },
      ),
      placed(
        'l',
        'console.link',
        {
          title: 'Stays',
          label: 'Hotels',
          url: 'http://databrowser.localhost:8800/dataset/table/tourism/Accommodation',
        },
        { x: 6, y: 2, w: 6, h: 3 },
      ),
    ])
    await page.reload()
    await expect(
      main(page).getByRole('heading', { level: 2, name: 'Parking' }),
    ).toBeVisible()
    await scan(page, 'layout-view')
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    await scan(page, 'layout-edit')
  })

  test('shows a laid-out dashboard: sections, text, a map, a chart and link buttons', async ({
    page,
  }) => {
    const token = await openEmpty(page)
    await putDashboard(page, token, laidOut)
    await page.reload()
    await expect(
      main(page).getByRole('heading', {
        level: 2,
        name: 'Mobility in Bolzano',
      }),
    ).toBeVisible()
    await expect(
      main(page).locator('odh-timeseries-chart svg path').first(),
    ).toBeAttached()
    await shot(page, 'laid-out-1280')
  })
})
