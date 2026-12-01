import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'
import { mockQueues } from './queues-support.ts'
import { openAs } from './support.ts'

test.describe('the queues', () => {
  test('the live engine shows its run queues, step pools and database pools', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/flows')
    await page.getByRole('link', { name: 'Queues' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Queues' }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('table', { name: 'Run queues of the flows' })
        .or(page.getByText('No flow is active')),
    ).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Step queues of the worker pools' }),
    ).toContainText('catalog.engine.steps.builtin')
    await expect(
      page.getByRole('table', {
        name: 'Database pools of the orchestrator replica',
      }),
    ).toBeVisible()
  })

  test('a backlog sorts, filters and pauses, and the address keeps it', async ({
    page,
  }) => {
    await mockQueues(page)
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/queues')
    const table = page.getByRole('table', { name: 'Run queues of the flows' })
    const probe = table.getByRole('row', { name: /probe/ })
    await expect(probe).toContainText('Backlog')
    await expect(probe).toContainText('12 of 12')
    await expect(
      table.getByRole('columnheader', { name: 'Queued', exact: true }),
    ).toHaveAttribute('aria-sort', 'descending')

    await table.getByRole('button', { name: 'Flow', exact: true }).click()
    await expect(page).toHaveURL(/sort=flow&order=asc/)
    await expect(
      table.getByRole('columnheader', { name: 'Flow', exact: true }),
    ).toHaveAttribute('aria-sort', 'ascending')
    await expect(table.locator('tbody tr').first()).toContainText('content')

    await page
      .getByRole('button', { name: /Only flows with a backlog/ })
      .click()
    await expect(page).toHaveURL(/backlog=1/)
    await expect(table.locator('tbody tr')).toHaveCount(1)

    await page.getByRole('button', { name: 'Pause auto-refresh' }).click()
    await expect(page).toHaveURL(/live=0/)
    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Resume auto-refresh' }),
    ).toBeVisible()
    await expect(table.locator('tbody tr')).toHaveCount(1)

    await probe
      .getByRole('link', { name: 'Queued and running runs of probe' })
      .click()
    await expect(page).toHaveURL(
      /\/catalog\/pipelines\/runs\?status=queued,running&flow=probe$/,
    )
  })

  test('has no accessibility violation', async ({ page }) => {
    await mockQueues(page)
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/queues')
    await expect(
      page.getByRole('table', { name: 'Run queues of the flows' }),
    ).toBeVisible()
    await scan(page, 'queues')
  })
})
