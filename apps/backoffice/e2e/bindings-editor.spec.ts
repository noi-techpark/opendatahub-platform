import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'
import { openEngine } from './flows-support.ts'

// Against the live stack: creating, editing and deleting bindings. A binding of these specs has an
// id the stack's own bindings never have; each spec deletes the ones it made, also when it fails.

const datasetBinding = 'dataset.probe.museums.opendatahub-content.any'
const ownBinding = 'distribution.content.museums.pois'

test.describe('the binding editor', () => {
  test('creates a binding for one dataset and sees it decide on the distribution', async ({
    page,
  }) => {
    const engine = await openEngine(
      page,
      writer,
      '/catalog/pipelines/bindings/new?flow=probe',
    )
    await engine.deleteBinding(datasetBinding)
    try {
      await expect(
        page.getByRole('radio', { name: 'All matching distributions' }),
      ).toBeChecked()
      await page.getByRole('radio', { name: 'One dataset' }).click()
      await page.getByLabel('Dataset', { exact: true }).fill('museums')
      await page
        .getByLabel('Standard')
        .selectOption({ label: 'OpenDataHub content' })
      await page.getByLabel('Every', { exact: true }).fill('5')
      await page.getByLabel('Unit').selectOption('minutes')
      await page.getByRole('button', { name: 'Save binding' }).click()
      await expect(page).toHaveURL(new RegExp(`bindings/${datasetBinding}$`))
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'probe · museums · OpenDataHub content only · own schedule',
      )

      await page.goto('/catalog/pipelines/bindings?flow=probe')
      const row = page.getByRole('row').filter({
        hasText: 'museums · OpenDataHub content only · own schedule',
      })
      await expect(row).toContainText('every 5 minutes')
      await page.getByLabel('Applies to').selectOption('dataset')
      await expect(page).toHaveURL(/scope=dataset/)
      await expect(page.getByTestId('summary')).toHaveText('1 binding.')

      await page.goto('/catalog/distributions/museums.pois')
      const probe = page.locator('article[data-flow="probe"]')
      await expect(probe.getByTestId('decided-by')).toContainText(
        "museums · OpenDataHub content only · own schedule (the dataset's settings",
      )
      await expect(probe).toContainText('every 5 minutes')

      await page.goto('/catalog/pipelines/distributions?q=museums.pois')
      await expect(
        page
          .locator('article[data-distribution="museums.pois"]')
          .getByRole('link', {
            name: 'museums · OpenDataHub content only · own schedule',
          }),
      ).toBeVisible()
    } finally {
      await engine.deleteBinding(datasetBinding)
    }
    expect(await engine.binding(datasetBinding)).toBeNull()
  })

  test('refuses a dataset the catalog does not have', async ({ page }) => {
    await openAs(
      page,
      writer,
      '/catalog/pipelines/bindings/new?flow=probe&scope=dataset',
    )
    await page.getByLabel('Dataset', { exact: true }).fill('no-such-dataset')
    await page.getByRole('button', { name: 'Save binding' }).click()
    await expect(page.getByRole('alert')).toContainText('no-such-dataset')
    await expect(page).toHaveURL(/bindings\/new/)
  })

  test('asks what a new binding is for, starts from another one, then edits pins and schedule and deletes it', async ({
    page,
  }) => {
    const engine = await openEngine(
      page,
      writer,
      '/catalog/pipelines/bindings/new?flow=content',
    )
    test.skip(
      (await engine.binding(ownBinding)) !== null,
      'museums.pois already has its own content binding',
    )
    try {
      await expect(
        page.getByRole('radio', { name: 'All matching distributions' }),
      ).toBeChecked()
      await page.getByRole('radio', { name: 'One distribution' }).click()
      await page
        .getByLabel('Distribution', { exact: true })
        .fill('museums.pois')
      await page.getByLabel('Start from the settings of').selectOption({
        label: 'Every distribution (OpenDataHub content, Static)',
      })
      await expect(page.getByLabel('Unit')).toHaveValue('days')
      await page.getByRole('button', { name: 'Save binding' }).click()
      await expect(page).toHaveURL(new RegExp(`bindings/${ownBinding}$`))
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'content · museums.pois · own schedule',
      )

      const pin = page.locator('[data-script-pin="content.geometry"]')
      await expect(pin).toContainText('Run by')
      await pin.getByLabel('content.geometry').selectOption('1')
      await page.getByRole('button', { name: 'Save binding' }).click()
      await expect(page.getByText('Saved, now at version 2.')).toBeVisible()
      await expect(pin.getByLabel('content.geometry')).toHaveValue('1')
      await pin.getByLabel('content.geometry').selectOption('')
      await page.getByRole('button', { name: 'Save binding' }).click()
      await expect(page.getByText('Saved, now at version 3.')).toBeVisible()

      await page.getByLabel('Every', { exact: true }).fill('2')
      await page.getByLabel('Unit').selectOption('hours')
      await page.getByRole('button', { name: 'Save binding' }).click()
      await expect(page.getByText('Saved, now at version 4.')).toBeVisible()
      expect((await engine.binding(ownBinding))?.schedule).toEqual({
        everySeconds: 7200,
      })
      await expect(
        page.getByRole('heading', { level: 2, name: 'History' }),
      ).toBeVisible()
      await expect(
        page.getByRole('listitem').filter({ hasText: 'Before:' }).first(),
      ).toBeVisible()

      await page.getByRole('button', { name: 'Delete binding…' }).click()
      await page
        .getByRole('dialog', {
          name: 'Delete content · museums.pois · own schedule?',
        })
        .getByRole('button', { name: 'Delete', exact: true })
        .click()
      await expect(page).toHaveURL(/\/pipelines\/bindings\?flow=content$/)
    } finally {
      await engine.deleteBinding(ownBinding)
    }
    expect(await engine.binding(ownBinding)).toBeNull()
  })

  test('shows a viewer a binding without the controls that change it', async ({
    page,
  }) => {
    await openAs(
      page,
      'pipeline-viewer',
      '/catalog/pipelines/bindings/rule.content.opendatahub-content.static',
    )
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /^content · Every distribution/,
      }),
    ).toBeVisible()
    await expect(page.getByText('Only authors change bindings.')).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Save binding' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Delete binding…' }),
    ).toHaveCount(0)
  })

  test('sends a viewer who opens the new binding page away from it', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/pipelines/bindings/new')
    await expect(page).toHaveURL(/\/no-access\?role=pipeline-author/)
  })
})

test.describe('the pipelines of one distribution', () => {
  test('changes the settings and the schedule of one distribution from generated forms', async ({
    page,
  }) => {
    const engine = await openEngine(
      page,
      writer,
      '/catalog/distributions/museums.pois',
    )
    test.skip(
      (await engine.binding(ownBinding)) !== null,
      'museums.pois already has its own content binding',
    )
    try {
      await expect(
        page
          .getByRole('main')
          .getByRole('heading', { level: 2, name: 'Pipelines', exact: true }),
      ).toBeVisible()
      const content = page.locator('article[data-flow="content"]')
      await expect(content).toContainText('Revision 1, active')
      await expect(content).toContainText('every day')
      await expect(content.getByTestId('script-revisions')).toContainText(
        'content.geometry',
      )

      await content.getByRole('button', { name: 'Change settings…' }).click()
      const dialog = page.getByRole('dialog', {
        name: 'Change the settings of content for one distribution',
      })
      const pageSize = dialog.locator('[data-param="pageSize"]')
      await expect(pageSize.getByRole('spinbutton')).toBeDisabled()
      await pageSize
        .locator('label')
        .filter({ has: page.getByRole('checkbox') })
        .click()
      await pageSize.getByRole('spinbutton').fill('50')
      await dialog.getByRole('button', { name: 'Save' }).click()
      await expect(
        content
          .getByRole('status')
          .filter({ hasText: 'Changed the settings of content' }),
      ).toBeVisible()
      await expect(content).toContainText('pageSize: 50')

      await content.getByRole('button', { name: 'Change schedule…' }).click()
      const schedule = page.getByRole('dialog', {
        name: 'Change the schedule of content for one distribution',
      })
      await schedule.getByLabel('Every', { exact: true }).fill('1')
      await schedule.getByLabel('Unit').selectOption('hours')
      await schedule.getByRole('button', { name: 'Save' }).click()
      await expect(content).toContainText('every hour')
    } finally {
      await engine.deleteBinding(ownBinding)
    }
  })

  test('disables a flow for the distribution and enables it again, and runs one', async ({
    page,
  }) => {
    const engine = await openEngine(
      page,
      writer,
      '/catalog/distributions/museums.pois',
    )
    const own = 'distribution.probe.museums.pois'
    test.skip(
      (await engine.binding(own)) !== null,
      'museums.pois already has its own probe',
    )
    try {
      await page.getByRole('button', { name: 'Disable flow probe' }).click()
      await page
        .getByRole('dialog', { name: 'Disable probe for this distribution?' })
        .getByRole('button', { name: 'Disable', exact: true })
        .click()
      await expect(page.locator('article[data-flow="probe"]')).toHaveCount(0)
      await expect(
        page.getByText('Disabled for this distribution'),
      ).toBeVisible()
      await page.getByRole('button', { name: 'Enable flow probe' }).click()
      await expect(page.locator('article[data-flow="probe"]')).toBeVisible()

      await page
        .locator('article[data-flow="probe"]')
        .getByRole('button', { name: /^Run now/ })
        .click()
      await expect(page.getByText('Run of probe queued.')).toBeVisible()
    } finally {
      await engine.deleteBinding(own)
    }
  })

  test('follows the last run of a flow to its detail', async ({ page }) => {
    await openAs(page, writer, '/catalog/distributions/museums.pois')
    await page
      .locator('article[data-flow="content"]')
      .getByRole('link', { name: /Run details of the last content run/ })
      .click()
    await expect(page).toHaveURL(/\/pipelines\/runs\//)
  })
})
