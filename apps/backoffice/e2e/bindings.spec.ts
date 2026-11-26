import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'
import { checkboxLabel, openEngine, restoring } from './flows-support.ts'
import { pick } from './select.ts'

// Against the live stack: the bindings tab. The one spec that pauses a binding lifts it again.

const rule = 'rule.probe.any.any'
const ruleName = 'probe · Every distribution'

test.describe('the bindings tab', () => {
  test('lists the bindings of a flow with their schedule, and explains the precedence', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    await page
      .locator('article[data-flow="content"]')
      .getByRole('link', { name: /Edit trigger/ })
      .click()
    await expect(page).toHaveURL(/\/pipelines\/bindings\?flow=content$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bindings of content' }),
    ).toBeVisible()
    await expect(page.getByTestId('precedence')).toBeVisible()
    await expect(page.getByTestId('summary')).toContainText('bindings.')

    const row = page
      .getByRole('row')
      .filter({ hasText: 'Every distribution (Open Data Hub content, Static)' })
    await expect(row).toContainText('every day')
    await expect(row).toContainText('Enabled')
    await expect(page.getByRole('link', { name: 'New binding' })).toBeVisible()
  })

  test('filters in the address and keeps the filters on reload', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/bindings')
    const summary = page.getByTestId('summary')
    await expect(summary).toContainText('bindings.')
    const search = page.getByLabel('Search bindings')
    await search.fill('gtfs')
    await expect(page).toHaveURL(/q=gtfs/)
    await expect(summary).toContainText(/^\d+ bindings?\.$/)
    await expect(
      page.getByRole('link', { name: 'probe', exact: true }),
    ).toHaveCount(0)
    await page.reload()
    await expect(page.getByLabel('Search bindings')).toHaveValue('gtfs')
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page).toHaveURL(/\/pipelines\/bindings$/)

    await pick(page.getByLabel('Applies to'), 'all')
    await expect(page).toHaveURL(/scope=all/)
    await expect(
      page.getByRole('link', { name: 'projection', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'probe', exact: true }),
    ).toHaveCount(0)
    await pick(page.getByLabel('Applies to'), '')
    await page.getByLabel('Search bindings').fill('no-such-binding')
    await expect(page.getByText('No binding matches.')).toBeVisible()
  })

  test('pauses a selected binding and resumes it', async ({ page }) => {
    const engine = await openEngine(
      page,
      writer,
      '/catalog/pipelines/bindings?flow=probe',
    )
    expect(
      (await engine.binding(rule))?.paused,
      `${rule} starts unpaused`,
    ).toBeNull()
    await restoring(engine, async () => {
      await expect(
        page.getByRole('heading', { level: 1, name: 'Bindings of probe' }),
      ).toBeVisible()
      const row = page.getByRole('row').filter({
        has: page.getByRole('checkbox', {
          name: `Select binding ${ruleName}`,
          exact: true,
        }),
      })
      await expect(row).toContainText('every 15 minutes')

      await checkboxLabel(page, `Select binding ${ruleName}`).click()
      const bar = page.getByTestId('bulk-bar')
      await expect(bar).toContainText('1 selected')
      await bar.getByRole('button', { name: 'Pause selected' }).click()
      const dialog = page.getByRole('dialog', {
        name: 'Pause 1 selected binding?',
      })
      await dialog.getByLabel('Reason (optional)').fill('e2e: pause check')
      await dialog.getByRole('button', { name: 'Pause', exact: true }).click()
      await expect(page.getByText('Paused 1 binding.')).toBeVisible()
      await expect(row).toContainText('e2e: pause check')
      expect((await engine.binding(rule))?.paused?.pausedBy).toBeTruthy()
      await expect(
        page.getByRole('switch', { name: 'All pipelines active' }),
      ).toBeChecked()
      await expect(
        page.getByText(/probe · Every distribution is paused since/),
      ).toBeVisible()

      await page.getByRole('button', { name: 'Paused only' }).click()
      await expect(page).toHaveURL(/paused=1/)
      await checkboxLabel(page, 'Select all bindings on this page').click()
      await page.getByRole('button', { name: 'Resume selected' }).click()
      await page
        .getByRole('dialog', { name: 'Resume 1 selected binding?' })
        .getByRole('button', { name: 'Resume', exact: true })
        .click()
      await expect(page.getByText('Resumed 1 binding.')).toBeVisible()
      expect((await engine.binding(rule))?.paused).toBeNull()
    })
  })

  test('shows a viewer the bindings to open, not to change', async ({
    page,
  }) => {
    await openAs(
      page,
      'pipeline-viewer',
      '/catalog/pipelines/bindings?flow=content',
    )
    await expect(page.getByRole('link', { name: 'New binding' })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Delete binding/ }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('link', { name: /^Open binding content ·/ }).first(),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: /^Edit binding/ })).toHaveCount(
      0,
    )
  })

  test('shows an operator the pause levers on the bindings, not the author ones', async ({
    page,
  }) => {
    await openAs(
      page,
      'pipeline-operator',
      '/catalog/pipelines/bindings?flow=probe',
    )
    await expect(page.getByRole('link', { name: 'New binding' })).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /^Delete binding/ }),
    ).toHaveCount(0)
    await checkboxLabel(page, `Select binding ${ruleName}`).click()
    const bar = page.getByTestId('bulk-bar')
    await expect(
      bar.getByRole('button', { name: 'Pause selected' }),
    ).toBeVisible()
    await bar.getByRole('button', { name: 'Clear selection' }).click()
    await expect(bar).toHaveCount(0)
    await expect(
      page.getByRole('switch', { name: 'All pipelines active' }),
    ).toBeEnabled()
  })
})
