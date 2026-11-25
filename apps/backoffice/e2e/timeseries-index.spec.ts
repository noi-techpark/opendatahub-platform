import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'

test.describe('the timeseries index', () => {
  test('shows its status and run history, and rebuilds it', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog')
    await page
      .getByRole('navigation', { name: 'Catalog sections' })
      .getByRole('link', { name: 'Timeseries index' })
      .click()
    await expect(page).toHaveURL(/\/catalog\/timeseries$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Timeseries index' }),
    ).toBeVisible()
    const status = page.locator('section', {
      has: page.getByRole('heading', { name: 'Status' }),
    })
    await expect(status.getByText('Last built')).toBeVisible()
    await expect(status.getByText(/^\d[\d,. ]*$/)).toBeVisible()
    const history = page.locator('section', {
      has: page.getByRole('heading', { name: 'Run history' }),
    })
    await expect(
      history
        .locator('tbody tr')
        .first()
        .or(history.getByText(/^No timeseries-index run/)),
    ).toBeVisible()

    const queued = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/orchestrator/flow-runs'),
    )
    await page.getByRole('button', { name: 'Rebuild now' }).click()
    const response = await queued
    if (response.status() === 409) {
      await expect(
        page.getByRole('status').filter({ hasText: 'already running' }),
      ).toBeVisible()
      return
    }
    expect(response.status()).toBe(202)
    const run = (await response.json()) as { id: string }
    await expect(
      page.getByRole('status').filter({ hasText: 'Rebuild queued.' }),
    ).toBeVisible()
    await expect(
      history.locator('tbody tr').first().locator(`a[href$="${run.id}"]`),
    ).toBeVisible()
  })
})
