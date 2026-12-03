import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'
import { openEngine } from './flows-support.ts'
import { editPath } from './script-edit-support.ts'
import {
  chooseFromMenu,
  closeDetails,
  closeModal,
  ensureScratch,
  openDetails,
  openFlowEditor,
  step,
  wideViewport,
  yamlText,
} from './edit-loop-support.ts'
import { closedDistribution, firstDataset, openAs, writer } from './support.ts'

// Read-only: nothing is stored, activated or run. Every scan is of the light theme, the only one.

test.describe('accessibility of the catalog pages', () => {
  test('the lists of the catalog', async ({ page }) => {
    await openAs(page, writer, '/catalog/datasets')
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible()
    await scan(page, 'datasets')

    for (const section of [
      'distributions',
      'providers',
      'data-services',
      'tools',
      'timeseries',
    ]) {
      await page.goto(`/catalog/${section}`)
      await expect(
        page.getByRole('main').getByRole('heading', { level: 1 }),
      ).toBeVisible()
      await scan(page, section)
    }
  })

  test('a dataset and the providers table of a distribution', async ({
    page,
  }) => {
    const dataset = await firstDataset()
    await openAs(page, writer, `/catalog/datasets/${dataset.id}`)
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible()
    await scan(page, 'dataset')

    const distribution = await closedDistribution()
    await page.goto(`/catalog/distributions/${distribution.id}`)
    await expect(
      page
        .getByRole('table', { name: /^Providers/ })
        .locator('tbody tr')
        .first(),
    ).toBeVisible()
    await scan(page, 'distribution-providers')
  })

  test('the no-access screen of a person without a role', async ({ page }) => {
    await openAs(page, 'user', '/catalog/datasets')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'no-access')
  })

  test('the not-found page', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'not-found')
  })
})

test.describe('accessibility of the pipelines', () => {
  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      await ensureScratch(
        await openEngine(page, writer, '/catalog/pipelines/flows'),
      )
    } finally {
      await context.close()
    }
  })

  test('the lists of flows, bindings, distributions, runs and scripts', async ({
    page,
  }) => {
    await openAs(page, writer, '/catalog/pipelines/flows')
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible()
    await scan(page, 'flows')

    for (const section of ['bindings', 'distributions', 'runs', 'scripts']) {
      await page.goto(`/catalog/pipelines/${section}`)
      await expect(
        page.getByRole('main').getByRole('heading', { level: 1 }),
      ).toBeVisible()
      await page.waitForLoadState('networkidle')
      await scan(page, `pipelines-${section}`)
    }
  })

  test.describe('the flow editor', () => {
    test.use({ viewport: wideViewport })

    test('the canvas, a step, the trigger, the problems, the changes, the revisions and the dialog', async ({
      page,
    }) => {
      await openFlowEditor(page)
      await scan(page, 'flow-edit')

      await openDetails(page, 'first')
      await scan(page, 'flow-step')
      await closeDetails(page)

      await step(page, '@trigger').dblclick()
      await expect(page.getByTestId('trigger-note')).toBeVisible()
      await scan(page, 'flow-trigger')
      await closeModal(page)

      const broken = (await yamlText(page)).replace(
        'kind: script',
        'kind: builtin',
      )
      await chooseFromMenu(page, 'Code')
      await page.getByRole('textbox', { name: /^YAML of/ }).click()
      await page.keyboard.press('Control+A')
      await page.keyboard.insertText(broken)
      await closeModal(page)
      await chooseFromMenu(page, 'Problems')
      await expect(page.getByText(/unknown step type/).first()).toBeVisible()
      await closeModal(page)
      await page.getByTestId('dirty').click()
      await expect(page.locator('[data-test="diff-pane"]')).toBeVisible()
      await scan(page, 'flow-problems')
      await page.getByRole('button', { name: 'Discard changes' }).click()
      await closeModal(page).catch(() => undefined)
      await expect(page.getByTestId('dirty')).toHaveCount(0)

      await page.getByTestId('revisions-button').click()
      await expect(page.getByTestId('flow-revisions')).toBeVisible()
      await scan(page, 'flow-revisions')
      await closeModal(page)

      await page.getByTestId('activate-toggle').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await scan(page, 'flow-dialog')
      await page.getByRole('button', { name: 'Cancel' }).click()
    })

    test('the flow editor on a narrow screen and the new flow', async ({
      page,
    }) => {
      await openAs(page, writer, '/catalog/pipelines')
      await page.setViewportSize({ width: 800, height: 1000 })
      await page.goto('/catalog/pipelines/flows/new')
      await expect(page.locator('.vue-flow__node').first()).toBeVisible()
      await scan(page, 'flow-new')
    })
  })

  test.describe('the script editor', () => {
    test('the source, long lines, the comparison and the dialog, on the scratch script', async ({
      page,
    }) => {
      page.on('dialog', (dialog) => void dialog.accept())
      await openAs(page, writer, editPath)
      await expect(page.locator('[data-test="base"]')).toBeVisible()
      await scan(page, 'script-edit')

      await page.getByRole('textbox', { name: /Python source of/ }).click()
      await page.keyboard.press('Control+A')
      await page.keyboard.insertText(
        `x = "${'long '.repeat(80)}"\n${'y = 1\n'.repeat(60)}`,
      )
      await scan(page, 'script-long')
      await page.getByRole('button', { name: 'Discard changes' }).click()

      await page.getByRole('tab', { name: 'Revisions' }).click()
      await page
        .getByRole('button', { name: /^Compare revision \d+ with/ })
        .first()
        .click()
      await expect(page.locator('[data-test="diff-pane"]')).toBeVisible()
      await scan(page, 'script-compare')

      await page
        .getByRole('button', { name: /^Activate revision \d+/ })
        .first()
        .click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await scan(page, 'script-dialog')
      await page.getByRole('button', { name: 'Cancel' }).click()
    })

    test('the new script', async ({ page }) => {
      await openAs(page, writer, '/catalog/pipelines/scripts/new')
      await expect(page.getByLabel('Name')).toBeVisible()
      await scan(page, 'script-new')
    })
  })
})

test('keyboard users reach the content and the sidebar', async ({ page }) => {
  await openAs(page, writer, '/catalog/datasets')
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  const sidebar = page.getByRole('navigation', { name: 'Account' })
  await sidebar.getByRole('link', { name: 'Tools' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/catalog\/tools$/)
})
