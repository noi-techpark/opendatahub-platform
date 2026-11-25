import { expect, test } from '@playwright/test'
import { ids, mockRuns, type EngineMock } from './runs-support.ts'
import { distributionWith, firstDataset, openAs, writer } from './support.ts'
import { pick } from './select.ts'

function mock(extra: Partial<EngineMock> = {}): EngineMock {
  return { recorded: { retries: [], dismissals: [] }, ...extra }
}

test.describe('the runs on the live engine', () => {
  test('lists the runs, switches the view and filters by flow', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/runs')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Runs' }),
    ).toBeVisible()
    const views = page.getByRole('group', { name: 'Run views' })
    await expect(
      views.getByRole('button', { name: 'Needs attention', pressed: true }),
    ).toBeVisible()
    await views.getByRole('button', { name: 'All runs' }).click()
    await expect(page).toHaveURL(/status=&dismissed=all/)
    await expect(
      page
        .getByRole('table')
        .or(page.getByText('No run matches these filters.')),
    ).toBeVisible()

    const form = page.getByRole('form', { name: 'Filter runs' })
    await pick(form.getByLabel('Flow', { exact: true }), 'probe')
    await form.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page).toHaveURL(/flow=probe/)
    await expect(
      page
        .getByRole('table')
        .or(page.getByText('No run matches these filters.')),
    ).toBeVisible()
    await expect(page.locator('tbody')).not.toContainText('content')
  })

  test('opens the newest run and shows its summary', async ({ page }) => {
    await openAs(
      page,
      'pipeline-viewer',
      '/catalog/pipelines/runs?status=&dismissed=all',
    )
    const first = page.locator('tbody tr').first()
    test.skip((await first.count()) === 0, 'The stack has no run yet.')
    await first.getByRole('link').first().click()
    await expect(page).toHaveURL(/\/catalog\/pipelines\/runs\/[0-9a-f-]{36}$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId('run-outcome')).not.toBeEmpty()
    await expect(page.getByText('Run id')).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Step / })).toBeVisible()
  })
})

test.describe('a failed run', () => {
  test('is dismissed from the list with a reason', async ({ page }) => {
    const recorded = mock()
    await mockRuns(page, recorded)
    await openAs(page, 'pipeline-operator', '/catalog/pipelines/runs')
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await expect(page.getByRole('table')).toContainText('Failed at geometry')
    await page
      .getByRole('button', { name: 'Dismiss the content run of museums.pois' })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Dismiss this run?' })
    await dialog.getByLabel('Reason (optional)').fill('Upstream outage')
    await dialog.getByRole('button', { name: 'Dismiss' }).click()
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Dismissed the content run.' }),
    ).toBeVisible()
    await expect(page.locator('tbody tr')).toHaveCount(0)
    expect(recorded.recorded.dismissals).toEqual([
      { reason: 'Upstream outage' },
    ])
  })

  test('hides every action from a viewer', async ({ page }) => {
    await mockRuns(page, mock())
    await openAs(page, 'pipeline-viewer', `/catalog/pipelines/runs`)
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await expect(page.getByRole('button', { name: /Dismiss/ })).toHaveCount(0)
    await page.goto(`/catalog/pipelines/runs/${ids.failed}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'content: museums.pois',
    )
    for (const name of [
      /Retry/,
      /Cancel run/,
      /Dismiss/,
      /Run again/,
      /Dry run again/,
    ])
      await expect(page.getByRole('button', { name })).toHaveCount(0)
  })

  test('is read step by step, with its error, files and comparison', async ({
    page,
  }) => {
    await mockRuns(
      page,
      mock({
        logs: [
          { seq: 1, level: 'error', message: 'out of memory at 513 records' },
        ],
      }),
    )
    await openAs(
      page,
      'pipeline-operator',
      `/catalog/pipelines/runs/${ids.failed}`,
    )
    await expect(page.getByTestId('run-outcome')).toHaveText(
      'Failed at step geometry',
    )
    await page.getByRole('button', { name: 'List', exact: true }).click()
    const geometry = page.locator('li[data-step="geometry"]')
    await expect(geometry).toContainText('script content.geometry@4')
    await expect(geometry).toContainText('After fetch (records)')
    await expect(
      page.getByText('Failed at geometry: Memory limit hit'),
    ).toBeVisible()
    await expect(page.getByRole('log', { name: 'Log entries' })).toContainText(
      'out of memory at 513 records',
    )
    await expect(page.locator('[data-test="stream-status"]')).toContainText(
      'complete log',
    )

    const tabs = page.getByRole('tab')
    await tabs.first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText('records.ndjson')).toBeVisible()
    await page.getByRole('button', { name: /Show first 20 lines/ }).click()
    await expect(page.getByLabel('First lines of records')).toContainText(
      '"type":"Feature"',
    )
    await page.getByRole('tab', { name: 'Compare with last success' }).click()
    await expect(
      page.getByText('Compared with the last succeeded run'),
    ).toBeVisible()
    await expect(page.getByText('replace /none = 513')).toBeVisible()
  })

  test('is retried behind a pause only when forced, and the new run reuses what it can', async ({
    page,
  }) => {
    const recorded = mock({
      pauseRetry: true,
      pauses: [
        {
          key: 'global',
          scope: 'global',
          reason: 'Cluster maintenance',
          pausedBy: 'bob',
          pausedAt: '2026-11-22T11:00:00Z',
        },
      ],
    })
    await mockRuns(page, recorded)
    await openAs(
      page,
      'pipeline-operator',
      `/catalog/pipelines/runs/${ids.failed}`,
    )
    await expect(page.getByText('Cluster maintenance')).toBeVisible()
    await page.getByRole('button', { name: 'Retry failed steps' }).click()
    await expect(page.getByTestId('held-by-pause')).toContainText(
      'Held by the pause on all pipelines',
    )
    await page.getByRole('button', { name: 'Retry anyway' }).click()
    await expect(page).toHaveURL(new RegExp(`/runs/${ids.retried}$`))
    expect(recorded.recorded.retries).toEqual([
      { force: false },
      { force: true },
    ])
    await expect(page.getByTestId('reuse-from')).toContainText('Retry of')
    await expect(page.getByTestId('rerun-steps')).toHaveText('geometry')
    await page.getByRole('button', { name: 'List', exact: true }).click()
    await expect(page.locator('li[data-step="fetch"]')).toContainText('Reused')
  })
})

test.describe('the engine sections of the catalog pages', () => {
  test('shows the projection on a dataset to a person with an engine role', async ({
    page,
  }) => {
    const dataset = await firstDataset()
    await openAs(page, writer, `/catalog/datasets/${dataset.id}`)
    const projection = page.locator('#projection')
    await expect(
      projection.getByRole('heading', { name: 'Projection' }),
    ).toBeVisible()
    await expect(
      projection.getByRole('button', { name: 'Project now' }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('navigation', { name: 'Sections' })
        .getByRole('link', { name: 'Projection' }),
    ).toBeVisible()
  })

  test('shows the slices flows wrote and the probes of a distribution', async ({
    page,
  }) => {
    const distribution = await distributionWith('opendatahub-timeseries')
    await openAs(page, writer, `/catalog/distributions/${distribution.id}`)
    const enhancements = page.locator('#enhancements')
    await expect(
      enhancements.getByRole('heading', { name: 'Enhancements' }),
    ).toBeVisible()
    await expect(
      enhancements
        .getByRole('columnheader', { name: 'Slice' })
        .or(enhancements.getByText(/^No flow has written a result/)),
    ).toBeVisible()
    const probes = page.locator('#probes')
    await expect(
      probes.getByRole('heading', { name: 'Recent probes' }),
    ).toBeVisible()
    await expect(
      probes
        .getByRole('columnheader', { name: 'Auth detected' })
        .or(probes.getByText('Not probed yet.')),
    ).toBeVisible()
    await expect(page.locator('#engine-flows')).toBeVisible()
  })

  test('keeps the engine sections away from an editor', async ({ page }) => {
    const distribution = await distributionWith('opendatahub-timeseries')
    const asked: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/orchestrator/')) asked.push(request.url())
    })
    await openAs(page, 'editor', `/catalog/distributions/${distribution.id}`)
    await expect(page.getByRole('heading', { name: 'Format' })).toBeVisible()
    await expect(page.locator('#probes')).toHaveCount(0)
    await expect(page.locator('#enhancements')).toHaveCount(0)
    await expect(page.locator('#engine-flows')).toHaveCount(0)
    expect(asked).toEqual([])
  })
})
