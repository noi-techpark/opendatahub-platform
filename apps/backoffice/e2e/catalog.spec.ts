import { expect, test, type Page } from '@playwright/test'
import {
  catalog,
  closedDistribution,
  firstDataset,
  openAs,
  writer,
} from './support.ts'

test.describe('the catalog module', () => {
  test('sends a visitor to Keycloak, and shows a person without a role no-access at the URL asked for', async ({
    page,
  }) => {
    await openAs(page, 'user', '/catalog/datasets?q=park')
    await expect(page).toHaveURL(/\/catalog\/datasets\?q=park$/)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'You have no role in the catalog',
      }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('navigation', { name: 'Account' })
        .getByRole('link', { name: 'Datasets' }),
    ).toHaveCount(0)
  })

  test('explains a page that needs another role, in place, and opens the one a person may use', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-viewer', '/catalog/datasets?q=park')
    await expect(page).toHaveURL(/\/catalog\/datasets\?q=park$/)
    await expect(page.getByText('It needs catalog-editor')).toBeVisible()
    await expect(page.getByText('pipeline-viewer')).toBeVisible()
    await page.reload()
    await expect(page).toHaveURL(/\/catalog\/datasets\?q=park$/)
    await expect(page.getByText('It needs catalog-editor')).toBeVisible()
    await page.getByRole('link', { name: 'Open a page you may use' }).click()
    await expect(page).toHaveURL(/\/catalog\/pipelines\/flows$/)
  })

  test('shows no-access at its own URL to a viewer who opens an author-only page', async ({
    page,
  }) => {
    const url = '/catalog/pipelines/bindings/new?flow=probe'
    await openAs(page, 'pipeline-viewer', url)
    await expect(page).toHaveURL(/\/bindings\/new\?flow=probe$/)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'This page needs a role you do not hold',
      }),
    ).toBeVisible()
    await expect(page.getByText('It needs pipeline-author')).toBeVisible()
    expect(page.url()).not.toContain('from=')
  })

  test('shows an editor the catalog sections', async ({ page }) => {
    await openAs(page, 'editor', '/catalog')
    await expect(page).toHaveURL(/\/catalog\/datasets$/)
    const sections = page.getByRole('navigation', { name: 'Account' })
    for (const name of [
      'Datasets',
      'Distributions',
      'Data services',
      'Tools',
    ]) {
      await expect(sections.getByRole('link', { name })).toBeVisible()
    }
    await expect(page.getByTestId('environment-badge')).toHaveText(/local$/i)
  })

  test('requires a category for a new dataset and registers nothing', async ({
    page,
  }) => {
    const writes: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().includes('/v1/')) {
        writes.push(`${request.method()} ${request.url()}`)
      }
    })
    await openAs(page, writer, '/catalog/datasets/new')
    await page.getByLabel('Id', { exact: true }).fill('never-registered')
    await page.getByLabel('Title (English)').fill('Never registered')
    const group = page.getByRole('group', { name: /^Categories/ })
    await expect(group.getByRole('checkbox')).toHaveCount(5)
    await expect(group.getByRole('checkbox', { checked: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Choose at least one category.')).toBeVisible()
    await group.locator('label', { hasText: 'Agriculture' }).click()
    await group.locator('label', { hasText: 'Municipality' }).click()
    await expect(
      group.getByRole('checkbox', { name: 'Agriculture' }),
    ).toBeChecked()
    await expect(
      group.getByRole('checkbox', { name: 'Municipality' }),
    ).toBeChecked()
    await expect(
      group.getByRole('checkbox', { name: 'Mobility' }),
    ).not.toBeChecked()
    expect(writes).toEqual([])
  })

  test('saves a dataset unchanged', async ({ page }) => {
    const dataset = await firstDataset()
    await openAs(page, writer, `/catalog/datasets/${dataset.id}`)
    await expect(
      page.getByRole('heading', { name: 'Classification' }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('group', { name: /^Categories/ })
        .getByRole('checkbox', { checked: true }),
    ).not.toHaveCount(0)
    await expect(page.getByText('DCAT-AP')).toHaveCount(0)
    const write = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().includes(`/v1/datasets/${dataset.id}`),
    )
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await write).ok()).toBe(true)
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved.' }),
    ).toBeVisible()
  })

  test('edits the providers table and saves it unchanged', async ({ page }) => {
    const distribution = await closedDistribution()
    const count = distribution.providers.length
    await openAs(page, writer, `/catalog/distributions/${distribution.id}`)
    const table = page.getByRole('table', { name: /^Providers/ })
    const rows = table.locator('tbody tr')
    await expect(rows).toHaveCount(count)
    await expect(table.getByRole('columnheader')).toHaveText([
      /Name/,
      'Technical provider',
      'License',
      'Closed',
      'Request access',
      'Order and removal',
    ])
    await expect(
      page.getByRole('textbox', { name: 'Name of provider 1', exact: true }),
    ).toHaveValue(distribution.providers[0]!.name)
    await expect(
      page.getByRole('checkbox', {
        name: 'Closed data of provider 1',
        exact: true,
      }),
    ).toBeChecked({ checked: distribution.providers[0]!.closed })

    if (count > 1) {
      const second = distribution.providers[1]!.name
      await page.getByRole('button', { name: `Move ${second} up` }).click()
      await expect(
        page.getByRole('textbox', { name: 'Name of provider 1', exact: true }),
      ).toHaveValue(second)
      await expect(
        page.getByRole('button', { name: `Move ${second} down` }),
      ).toBeFocused()
      await page.getByRole('button', { name: `Move ${second} down` }).click()
      await expect(
        page.getByRole('textbox', { name: 'Name of provider 2', exact: true }),
      ).toHaveValue(second)
    }

    await page.getByRole('button', { name: 'Add provider' }).click()
    await expect(rows).toHaveCount(count + 1)
    await expect(
      page.getByRole('textbox', {
        name: `Name of provider ${count + 1}`,
        exact: true,
      }),
    ).toBeFocused()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(rows.last()).toContainText('Required.')
    await page
      .getByRole('button', { name: `Remove provider ${count + 1}` })
      .click()
    await expect(rows).toHaveCount(count)
    const write = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().includes(`/v1/distributions/${distribution.id}`),
    )
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await write).ok()).toBe(true)
    const { data: saved } = await catalog().GET('/v1/distributions/{id}', {
      params: { path: { id: distribution.id } },
    })
    expect(saved?.providers).toEqual(distribution.providers)
  })

  test('edits a data service and a tool and restores them', async ({
    page,
  }) => {
    const client = catalog()
    const { data: services } = await client.GET('/v1/data-services')
    const { data: tools } = await client.GET('/v1/tools')
    const service = services?.items[0]
    const tool = tools?.items[0]
    if (!service || !tool)
      throw new Error('The stack has no data service or tool.')
    await openAs(page, writer, `/catalog/data-services/${service.id}`)
    await expect(page.getByLabel('Documentation URL')).toHaveValue(
      service.documentation ?? '',
    )
    await expect(page.getByLabel('Largest page size')).toHaveValue(
      String(service.maxPageSize ?? ''),
    )
    await restoring(page, service.detail.en.description ?? '')
    const { data: saved } = await client.GET('/v1/data-services/{id}', {
      params: { path: { id: service.id } },
    })
    expect(saved?.authentication).toBe(service.authentication)
    expect(saved?.documentation).toBe(service.documentation)
    expect(saved?.maxPageSize).toBe(service.maxPageSize)
    await page.goto(`/catalog/tools/${tool.id}`)
    await restoring(page, tool.detail.en.description ?? '')
  })
})

/** Saves a changed English description, then saves the original back, so nothing is left changed. */
async function restoring(page: Page, original: string) {
  const description = page.getByLabel(/^(Description|Tooltip) \(English\)/)
  const save = page.getByRole('button', { name: 'Save' })
  await expect(description).toHaveValue(original)
  try {
    await description.fill(`${original} (e2e)`)
    await save.click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved.' }),
    ).toBeVisible()
  } finally {
    await description.fill(original)
    await save.click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved.' }),
    ).toBeVisible()
  }
}
