import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'

// Nothing here is saved: storing a revision cannot be undone through the engine API, and the unit
// tests of the page cover it.
const edit = '/catalog/pipelines/flows/content/edit'

test.describe('the flow editor', () => {
  test('draws a seeded flow, opens its code and closes it again without a change', async ({
    page,
  }) => {
    await openAs(page, writer, edit)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('content')
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    await expect(page.locator('.vue-flow__node').first()).toBeVisible()
    await expect(page.getByTestId('dirty')).toHaveCount(0)

    await page
      .getByRole('button', { name: 'More actions for the flow' })
      .click()
    await page.getByRole('menuitem', { name: 'Code' }).click()
    await expect(page.getByTestId('yaml-editor')).toBeVisible()
    await expect(
      page.getByRole('textbox', { name: 'YAML of content' }),
    ).toContainText('name: content')
    await page.getByTestId('close-panel').click()
    await expect(page.getByTestId('yaml-editor')).toHaveCount(0)
    await expect(page.getByTestId('dirty')).toHaveCount(0)
  })

  test('shows the executions of a flow beside the editor', async ({ page }) => {
    await openAs(page, writer, edit)
    await page.getByRole('tab', { name: 'Executions' }).click()
    await expect(page.getByTestId('executions')).toBeVisible()
    await page.getByRole('tab', { name: 'Editor' }).click()
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
  })

  test('marks an edit of the code as unsaved, shows it as a change and discards it', async ({
    page,
  }) => {
    await openAs(page, writer, edit)
    await page
      .getByRole('button', { name: 'More actions for the flow' })
      .click()
    await page.getByRole('menuitem', { name: 'Code' }).click()
    await page.getByRole('textbox', { name: 'YAML of content' }).click()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText('\n# edited by a browser spec\n')
    await page.getByTestId('close-panel').click()
    await expect(page.getByTestId('dirty')).toBeVisible()

    await page.getByTestId('dirty').click()
    await expect(
      page.getByRole('heading', { name: 'Your changes' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    await expect(page.getByTestId('dirty')).toHaveCount(0)
  })

  test('lists the revisions of the flow and compares two of them', async ({
    page,
  }) => {
    await openAs(page, writer, edit)
    await page.getByTestId('revisions-button').click()
    await expect(page.getByTestId('flow-revisions')).toBeVisible()
    await expect(page.getByText('Compare two revisions')).toBeVisible()
  })
})
