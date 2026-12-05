import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'
import { firstCollection, openAs, writer } from './support.ts'

// Each run writes its own entry, named by the time it started, and deletes it at the end.
const title = `End-to-end entry ${new Date().toISOString()}`

test.describe('the changelog area', () => {
  test('writes a draft, publishes it and deletes it', async ({ page }) => {
    const collection = await firstCollection()
    await openAs(page, writer, '/catalog/changelog')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Changelog' }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'New entry' }).click()
    await expect(page).toHaveURL(/\/catalog\/changelog\/new$/)
    await page.getByLabel('Title (English)').fill(title)
    await page.getByRole('button', { name: 'Add subject' }).click()
    await page
      .getByRole('combobox', { name: 'Collection', exact: true })
      .fill(collection.detail.en?.title ?? collection.id)
    await page
      .locator(`[role="option"][data-value="collection:${collection.id}"]`)
      .click()
    await expect(
      page.locator('#preview').getByRole('heading', { name: title }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page).toHaveURL(/\/catalog\/changelog\/[0-9a-f-]{36}$/)
    await expect(page.getByTestId('changelog-state')).toContainText('Draft')

    await page.goto('/catalog/changelog?state=draft&pagesize=100')
    await page.getByRole('link', { name: title }).click()

    await page.getByRole('button', { name: 'Publish now' }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByTestId('changelog-state')).toContainText('Published')
    await scan(page, 'changelog editor')

    await page.getByRole('button', { name: 'Delete…' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete', exact: true })
      .click()
    await expect(page).toHaveURL(/\/catalog\/changelog$/)
    await expect(page.getByRole('link', { name: title })).toHaveCount(0)
  })

  test('fits a phone without scrolling sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openAs(page, writer, '/catalog/changelog/new')
    await expect(page.getByLabel('Title (English)')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
