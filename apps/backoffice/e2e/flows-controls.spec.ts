import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'
import { openEngine, restoring } from './flows-support.ts'
import { enterText, expectPicked } from './select.ts'

// Against the live stack: the lists of flows and scripts, and the pause switch of a flow, which
// every spec that pauses lifts again.

test.describe('the flow list', () => {
  test('summarises triggers and last runs, and filters in the address', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Flows' }),
    ).toBeVisible()
    const probe = page.locator('article[data-flow="probe"]')
    await expect(probe).toContainText('Per distribution')
    await expect(probe).toContainText('Every 15 minutes')
    await expect(
      probe.getByRole('switch', { name: 'probe active' }),
    ).toBeChecked()
    await expect(page.locator('article[data-flow="projection"]')).toContainText(
      'Per dataset',
    )
    await expect(
      page.locator('article[data-flow="timeseries-index"]'),
    ).toContainText('The catalog')

    await page.getByLabel('Search flows').fill('gtfs')
    await expect(page).toHaveURL(/q=gtfs/)
    await expect(page.locator('article[data-flow="gtfs"]')).toBeVisible()
    await expect(page.locator('article[data-flow="probe"]')).toHaveCount(0)
    await page.reload()
    await expect(page.getByLabel('Search flows')).toHaveValue('gtfs')
    await page.getByLabel('Search flows').fill('no-such-flow')
    await expect(page.getByText('No flow matches these filters.')).toBeVisible()
  })

  test('pauses a flow with a reason, shows the banner and resumes it', async ({
    page,
  }) => {
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    await restoring(engine, async () => {
      const toggle = page.getByRole('switch', { name: 'probe active' })
      await expect(toggle).toBeChecked()
      await toggle.click()
      const dialog = page.getByRole('dialog', { name: 'Pause probe?' })
      await dialog.getByLabel('Reason (optional)').fill('e2e: pause check')
      await dialog.getByRole('button', { name: 'Pause', exact: true }).click()
      await expect(dialog).toBeHidden()
      await expect(toggle).not.toBeChecked()

      const banner = page.getByRole('status').filter({
        hasText: 'Schedules and triggers are paused',
      })
      await expect(banner).toContainText('e2e: pause check')
      await expect(banner).toContainText('bindings of probe are paused')
      await banner.getByRole('link', { name: /Show/ }).click()
      await expect(page).toHaveURL(/\/bindings\?.*flow=probe/)
      await expect(page).toHaveURL(/paused=1/)
      await page.goBack()

      const chip = page.getByRole('button', { name: /Paused only/ })
      await chip.click()
      await expect(page).toHaveURL(/paused=1/)
      await expect(page.locator('article[data-flow]')).toHaveCount(1)
      await expect(page.locator('article[data-flow="probe"]')).toBeVisible()

      await toggle.click()
      await page
        .getByRole('dialog', { name: 'Resume probe?' })
        .getByRole('button', { name: 'Resume', exact: true })
        .click()
      await expect(banner).toHaveCount(0)
      await expect(page.locator('article[data-flow]')).toHaveCount(0)
      await chip.click()
      await expect(toggle).toBeChecked()
    })
  })

  test('resumes a pause from the banner', async ({ page }) => {
    const engine = await openEngine(page, writer, '/catalog/pipelines/flows')
    await restoring(engine, async () => {
      await page.getByRole('switch', { name: 'probe active' }).click()
      await page
        .getByRole('dialog', { name: 'Pause probe?' })
        .getByRole('button', { name: 'Pause', exact: true })
        .click()
      await page
        .getByRole('button', { name: 'Resume the paused bindings of probe' })
        .click()
      await page
        .getByRole('dialog', { name: /^Resume the paused bindings of probe/ })
        .getByRole('button', { name: 'Resume', exact: true })
        .click()
      await expect(
        page.getByText('Schedules and triggers are paused'),
      ).toHaveCount(0)
      await expect(
        page.getByRole('switch', { name: 'probe active' }),
      ).toBeChecked()
    })
  })

  test('runs a flow for a distribution', async ({ page }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    await page.getByRole('button', { name: 'Run probe now' }).click()
    const dialog = page.getByRole('dialog', { name: 'Run probe' })
    await enterText(dialog.getByLabel('Distribution'), 'museums.pois')
    await dialog.getByRole('button', { name: 'Run now' }).click()
    await expect(page.getByText('Run of probe queued.')).toBeVisible()
  })

  test('links a flow to the distributions it runs for and to its bindings', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    const content = page.locator('article[data-flow="content"]')
    await content.getByRole('link', { name: /Distributions \(\d+\)/ }).click()
    await expect(page).toHaveURL(/\/pipelines\/distributions\?flow=content/)
    await expectPicked(page.getByLabel('Flow', { exact: true }), 'content')
    await page.goBack()
    await page
      .locator('article[data-flow="content"]')
      .getByRole('link', { name: /Edit trigger/ })
      .click()
    await expect(page).toHaveURL(/\/pipelines\/bindings\?flow=content$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bindings of content' }),
    ).toBeVisible()
  })

  test('shows a viewer the flows without any control that changes them', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/flows')
    await expect(page.locator('article[data-flow="probe"]')).toBeVisible()
    await expect(page.getByRole('link', { name: 'New flow' })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Run .* now$/ }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('switch', { name: 'probe active' }),
    ).toBeDisabled()
    await expect(
      page.getByRole('link', { name: /Show trigger/ }).first(),
    ).toBeVisible()
  })
})

test.describe('a flow and its revisions', () => {
  test('reads the active revision and the history of a flow', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    await page.getByRole('link', { name: 'probe', exact: true }).click()
    await expect(page).toHaveURL(/\/pipelines\/flows\/probe$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'probe' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Edit flow' })).toBeVisible()
    await expect(page.getByLabel(/^YAML of revision/)).toContainText(
      'name: probe',
    )
    await expect(
      page.getByRole('link', { name: 'Bindings of probe' }),
    ).toBeVisible()

    const history = page.getByRole('table', { name: /Revisions of probe/ })
    await expect(history).toContainText('Active')
    await history
      .getByRole('button', { name: /Show the source of revision/ })
      .first()
      .click()
    await expect(
      page.getByRole('region', { name: /^Source of revision/ }),
    ).toContainText('name: probe')
    await history
      .getByRole('button', { name: /Show the diff of revision/ })
      .last()
      .click()
    await expect(
      page.getByText(/This is the first revision|compared with revision/),
    ).toBeVisible()
  })

  test('tells a viewer that only authors change flows', async ({ page }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/flows/probe')
    await expect(page.getByText('Only authors change flows.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Edit flow' })).toHaveCount(0)
  })
})

test.describe('the scripts', () => {
  test('lists the scripts and reads one with its revisions', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/scripts')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Scripts' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'New script' })).toBeVisible()
    const link = page.getByRole('link', {
      name: 'content.geometry',
      exact: true,
    })
    await expect(link).toHaveAttribute('href', /content\.geometry\/edit$/)
    await expect(
      page.getByRole('link', { name: 'content', exact: true }).first(),
    ).toBeVisible()

    await page.goto('/catalog/pipelines/scripts/content.geometry')
    await expect(
      page.getByRole('heading', { level: 1, name: 'content.geometry' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Edit script' })).toBeVisible()
    const history = page.getByRole('table', {
      name: /Revisions of content.geometry/,
    })
    await expect(history).toContainText('Active')
    await history
      .getByRole('button', { name: /Show the source of revision/ })
      .first()
      .click()
    await expect(
      page.getByRole('region', { name: /^Source of revision/ }).last(),
    ).not.toBeEmpty()
  })

  test('tells a viewer that only authors change scripts', async ({ page }) => {
    await openAs(
      page,
      'pipeline-viewer',
      '/catalog/pipelines/scripts/content.geometry',
    )
    await expect(page.getByText('Only authors change scripts.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Edit script' })).toHaveCount(0)
  })
})
