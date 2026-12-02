import { expect, test, type Page } from '@playwright/test'
import { addRail, placed, placeWidget } from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  withLanguages,
} from './support.ts'

// Add widget, concept A: the widget goes into the grid at once and is finished there.
const persona = 'user'

test.describe.configure({ mode: 'serial' })

test.describe('adding a widget in place', () => {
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
    await addRail(page)
      .getByRole('button', { name: 'Place Link in the dashboard' })
      .click()
    await expect(addRail(page).getByTestId('draft-position')).toContainText(
      'Row 3, column 9',
    )
  })

  test('shows the widget in the grid while it is set up, and takes it out on Cancel', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Link')
    await expect(widgets(page)).toHaveCount(3)
    const draft = widgets(page).last()
    await expect(draft).toBeInViewport()
    await expect(draft.getByText('New', { exact: true })).toBeVisible()
    await rail.getByLabel('Title').fill('Live title')
    await expect(draft).toContainText('Live title')
    await rail.getByRole('button', { name: 'Small' }).click()
    await rail.getByRole('button', { name: 'Move right' }).click()
    await expect(rail.getByTestId('draft-position')).toContainText('column 2')
    await shot(page, 'add-draft-1280')
    await rail.getByRole('button', { name: 'Cancel' }).click()
    await expect(widgets(page)).toHaveCount(2)
    await expect(page.getByRole('toolbar')).toContainText(
      'Nothing changed yet.',
    )
  })

  test('removes the draft on Escape, keeps it on Add to dashboard and undoes it at once', async ({
    page,
  }) => {
    await open(page)
    const rail = await placeWidget(page, 'Tokens')
    await page.keyboard.press('Escape')
    await expect(widgets(page)).toHaveCount(2)
    await rail
      .getByRole('button', { name: 'Place Tokens in the dashboard' })
      .click()
    await rail.getByRole('button', { name: 'Add to dashboard' }).click()
    await expect(widgets(page)).toHaveCount(3)
    await shot(page, 'add-added-1280')
    await page.getByRole('button', { name: 'Undo' }).last().click()
    await expect(widgets(page)).toHaveCount(2)
  })

  test('keeps the desktop layout while the drawer floats over the grid', async ({
    page,
  }) => {
    await open(page)
    await placeWidget(page, 'Text')
    await expect(page.locator('[data-breakpoint]')).toHaveAttribute(
      'data-breakpoint',
      'lg',
    )
  })
})
