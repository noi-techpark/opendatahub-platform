import { expect, test, type Page } from '@playwright/test'
import {
  addRail,
  inFreeView,
  laidOut,
  openAdvanced,
  overlap,
  placed,
  placeWidget,
  railBar,
  stubTimeseriesApi,
  scrollers,
} from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  withLanguages,
} from './support.ts'

// Add widget: the widget goes into the grid at once and is finished in the rail beside it.
const persona = 'user'

test.describe.configure({ mode: 'serial' })

test.describe('adding a widget in place', () => {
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

  async function open(page: Page) {
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, [
      placed('tok', 'console.tokens', {}, { x: 0, y: 0, w: 8, h: 4 }),
      placed(
        'txt',
        'console.text',
        { text: 'Notes' },
        { x: 8, y: 0, w: 4, h: 2 },
      ),
    ])
    await page.reload()
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
  }

  const widgets = (page: Page) => page.locator('[data-widget-id]')

  test('makes Add widget prominent: the toolbar, a tile at the end and Add here in a gap', async ({
    page,
  }) => {
    await open(page)
    await expect(
      page.getByRole('toolbar').getByRole('button', { name: 'Add widget' }),
    ).toBeVisible()
    await expect(page.getByTestId('add-widget-tile')).toBeVisible()
    const slot = page.getByRole('button', {
      name: 'Add a widget here: column 9, row 3, 4 × 2 free',
    })
    await expect(slot).toBeVisible()
    await shot(page, 'add-entry-points-1280')
    await slot.click()
    const rail = addRail(page)
    await rail
      .getByRole('button', { name: 'Place Link in the dashboard' })
      .click()
    await openAdvanced(rail)
    await expect(rail.getByTestId('draft-position')).toContainText(
      'Row 3, column 9',
    )
  })

  test('puts the widget in view beside the rail, never under it, and takes it out on Cancel', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Link')
    await expect(rail).toHaveAttribute('data-side', 'beside')
    await expect(widgets(page)).toHaveCount(3)
    const draft = widgets(page).last()
    await expect(draft).toBeInViewport()
    await expect(draft.getByText('New', { exact: true })).toBeVisible()
    expect(
      await overlap(draft, rail),
      'the rail sits beside the dashboard, which narrows',
    ).toBe(false)
    expect(await overlap(page.locator('[data-breakpoint]'), rail)).toBe(false)
    await expect(page.locator('[data-breakpoint]')).toHaveAttribute(
      'data-breakpoint',
      'lg',
    )
    await expect(rail.getByRole('heading', { level: 2 })).toBeFocused()
    await expect(page.getByTestId('rail-announcement')).toContainText(
      'is in your dashboard',
    )
    await rail.getByLabel('Title').fill('Live title')
    await expect(draft).toContainText('Live title')
    await rail.getByRole('button', { name: 'Small' }).click()
    await openAdvanced(rail)
    await rail.getByRole('button', { name: 'Move right' }).click()
    await expect(rail.getByTestId('draft-position')).toContainText('column 2')
    await shot(page, 'add-draft-1280')
    await rail.getByRole('button', { name: 'Cancel' }).click()
    await expect(widgets(page)).toHaveCount(2)
    await expect(addRail(page)).toHaveCount(0)
    await expect(page.getByRole('toolbar')).toContainText(
      'Nothing changed yet.',
    )
  })

  test('shows only what a link cannot do without on Basics, and the rest on Advanced', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Link')
    await expect(rail.getByLabel('Title')).toBeVisible()
    await expect(rail.getByLabel('Address')).toBeVisible()
    await expect(rail.getByLabel('Description')).toHaveCount(0)
    await expect(rail.getByLabel('Button label')).toHaveCount(0)
    await expect(rail.getByRole('spinbutton')).toHaveCount(0)
    await expect(rail).not.toContainText('Trusted')
    await openAdvanced(rail)
    await expect(rail.getByLabel('Description')).toBeVisible()
    await expect(rail.getByLabel('Button label')).toBeVisible()
    await expect(rail.getByRole('spinbutton', { name: 'Width' })).toBeVisible()
    await expect(rail).toContainText('About this widget')
  })

  test('folds into a bar on Escape that keeps Add to dashboard, then adds with an Undo toast', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Tokens')
    await page.keyboard.press('Escape')
    await expect(widgets(page)).toHaveCount(3)
    await expect(rail).toBeHidden()
    const bar = railBar(page)
    await expect(bar).toBeVisible()
    await expect(
      bar.getByRole('button', { name: 'Add to dashboard' }),
    ).toBeVisible()
    await shot(page, 'add-bar-1280')
    await bar.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(widgets(page)).toHaveCount(3)
    await expect(addRail(page)).toHaveCount(0)
    const toast = page.getByTestId('undo-toast')
    await expect(toast).toContainText(
      'Tokens added. Save the dashboard to keep it.',
    )
    await shot(page, 'add-added-1280')
    await toast.getByRole('button', { name: 'Undo' }).click()
    await expect(widgets(page)).toHaveCount(2)
  })

  test('leaves Escape to an open select, and folds the rail only on the next one', async ({
    page,
  }) => {
    await stubTimeseriesApi(page)
    await open(page)
    const rail = await placeWidget(page, 'Time series chart')
    const period = rail.getByRole('combobox', { name: 'Period' })
    await period.click()
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(rail).toBeVisible()
    await expect(railBar(page)).toHaveCount(0)
    await rail.getByRole('heading', { level: 2 }).focus()
    await page.keyboard.press('Escape')
    await expect(railBar(page)).toBeVisible()
  })

  test('gives focus back to Add widget on Cancel, and to the new widget on Add to dashboard', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Tokens')
    await rail.getByRole('button', { name: 'Cancel' }).click()
    await expect(
      page.getByRole('toolbar').getByRole('button', { name: 'Add widget' }),
    ).toBeFocused()
    const again = await placeWidget(page, 'Tokens')
    await again.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(
      widgets(page).last().locator(':focus'),
      'focus is in the frame of the widget just added',
    ).toHaveCount(1)
  })

  test('keeps the draft on Escape and removes it only on Cancel', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Text')
    await page.keyboard.press('Escape')
    await expect(railBar(page)).toBeVisible()
    await railBar(page)
      .getByRole('button', { name: 'Open the panel again' })
      .click()
    await expect(rail).toBeVisible()
    await rail.getByRole('button', { name: 'Cancel' }).click()
    await expect(widgets(page)).toHaveCount(2)
  })

  test('puts a new widget in view on a long dashboard, beside the rail, and only the rail scrolls', async ({
    page,
  }) => {
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    await expect(
      page.getByRole('heading', { level: 1, name: /Welcome back/ }),
    ).toBeVisible()
    await putDashboard(page, await bearer, laidOut)
    await page.reload()
    await page.getByRole('button', { name: 'Customise dashboard' }).click()
    const rail = await placeWidget(page, 'Link')
    const draft = widgets(page).last()
    await expect.poll(() => inFreeView(page, draft, rail)).toBe(true)
    expect(
      (await scrollers(page)).filter(
        (name) => !name.includes('add-widget-rail'),
      ),
    ).toEqual([])
    await shot(page, 'add-long-1280', false)
  })

  test('lets only the intended panels scroll', async ({ page }) => {
    await open(page)
    await placeWidget(page, 'Link')
    const scrolling = await scrollers(page)
    expect(
      scrolling.filter((name) => !name.includes('add-widget-rail')),
      'only the rail may scroll inside the page',
    ).toEqual([])
  })
})
