import { expect, test, type Locator, type Page } from '@playwright/test'
import { signInAs, withLanguages } from './support.ts'
import { pick } from './select.ts'

const prefix = 'e2e-'
const name = `${prefix}${Date.now()}`

// Tokens belong to the person, so these specs run one after the other.
test.describe.configure({ mode: 'serial' })

// Chips are buttons drawn by their text, which is what a person clicks.
async function choose(group: Locator, label: string) {
  await group.getByText(label, { exact: true }).click()
}

// Each API is a collapsible section; a lone one starts open, several start closed.
async function api(main: Locator, label: string): Promise<Locator> {
  const header = main.getByRole('button', { name: new RegExp(`^${label} `) })
  if ((await header.getAttribute('aria-expanded')) === 'false') {
    await header.click()
  }
  return main.getByRole('group', { name: `Access to ${label}`, exact: true })
}

async function revoke(page: Page, tokenName: string) {
  const main = page.getByRole('main')
  await main.getByRole('button', { name: `Actions for ${tokenName}` }).click()
  await page.getByRole('menuitem', { name: 'Revoke' }).click()
  const confirm = page.getByRole('dialog', { name: 'Revoke this token?' })
  await expect(confirm).toContainText(tokenName)
  await confirm.getByRole('button', { name: 'Revoke token' }).click()
  await expect(confirm).toBeHidden()
  await expect(main.getByText(tokenName)).toHaveCount(0)
}

async function revokeAll(page: Page) {
  await page.goto('/credentials')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible()
  for (;;) {
    const mine = main.getByRole('button', {
      name: new RegExp(`^Actions for ${prefix}`),
    })
    if ((await mine.count()) === 0) return
    const label = (await mine.first().getAttribute('aria-label')) ?? ''
    await revoke(page, label.replace('Actions for ', ''))
  }
}

test.describe('personal API tokens', () => {
  withLanguages(test, ['editor', 'anna'])

  test.afterEach(async ({ page }) => {
    await revokeAll(page)
  })

  test('creates a token, shows its value once and revokes it', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/credentials')
    const main = page.getByRole('main')
    await expect(main.getByText('You have no tokens yet.')).toBeVisible()
    await main.getByRole('link', { name: '+ Create token' }).click()
    await expect(page).toHaveURL(/\/credentials\/new$/)

    await main.getByLabel('Token name').fill(name)
    await pick(main.getByLabel('Expiration'), '30')
    const catalog = await api(main, 'Catalog')
    await choose(catalog, 'Selected roles')
    await choose(catalog, 'catalog-editor')
    await expect(
      main.getByText('Catalog: catalog-editor', { exact: true }),
    ).toBeVisible()
    await main.getByRole('button', { name: 'Create token' }).click()

    const dialog = page.getByRole('dialog', { name: 'Save your token' })
    await expect(dialog).toBeVisible()
    const secret = (await dialog.locator('output').textContent()) ?? ''
    expect(secret).toMatch(/^odh_pat_/)
    await expect(dialog.getByText(name)).toBeVisible()

    const stored = await page.evaluate(() =>
      JSON.stringify([
        ...Object.entries(localStorage),
        ...Object.entries(sessionStorage),
      ]),
    )
    expect(stored).not.toContain(secret)

    await dialog.getByRole('button', { name: 'I have saved it' }).click()
    await expect(page).toHaveURL(/\/credentials$/)
    await expect(page.getByText(secret)).toHaveCount(0)

    const row = main
      .getByRole('table', { name: 'Your API tokens' })
      .getByRole('row', { name: new RegExp(name) })
    await expect(row).toContainText('Catalog')
    await expect(row).toContainText('catalog-editor')
    await expect(row).toContainText('Not stored')

    await revoke(page, name)
  })

  test('builds a token with selected roles on two APIs as anna, then revokes it', async ({
    page,
  }) => {
    const anna = `${name}-anna`
    await signInAs(page, 'anna', '/credentials/new')
    const main = page.getByRole('main')
    await main.getByLabel('Token name').fill(anna)

    const timeseries = await api(main, 'Timeseries API')
    await choose(timeseries, 'Selected roles')
    await choose(timeseries, 'BDP_A22')
    const content = await api(main, 'Content API')
    await choose(content, 'Selected roles')
    await choose(content, 'IDM')
    await choose(content, 'ArticleNOIManager')

    const can = main.getByText('This token will be able to:').locator('..')
    await expect(can).toContainText('Timeseries API: BDP_A22')
    await expect(can).toContainText('Content API: IDM, ArticleNOIManager')
    await expect(can).toContainText('(always included)')

    await main.getByRole('button', { name: 'Create token' }).click()
    const dialog = page.getByRole('dialog', { name: 'Save your token' })
    await expect(dialog.locator('output')).toContainText('odh_pat_')
    await expect(dialog).toContainText('Timeseries API, Content API')
    await dialog.getByRole('button', { name: 'I have saved it' }).click()

    const row = main.getByRole('row', { name: new RegExp(anna) })
    await expect(row).toContainText('BDP_A22')
    await expect(row).not.toContainText('BDP_BLC')
    await expect(row).toContainText('IDM')
    await expect(row).toContainText('ArticleNOIManager')
    await expect(row).not.toContainText('EventNOIManager')

    await revoke(page, anna)
  })

  test('refuses an empty name, a name already taken and a selection of no role', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/credentials/new')
    const main = page.getByRole('main')
    const submit = main.getByRole('button', { name: 'Create token' })
    await expect(submit).toBeVisible()

    await submit.click()
    await expect(main.getByRole('alert')).toHaveText('Give the token a name.')

    const taken = `${name}-taken`
    await main.getByLabel('Token name').fill(taken)
    const catalog = await api(main, 'Catalog')
    await choose(catalog, 'Selected roles')
    await submit.click()
    await expect(catalog.getByRole('alert')).toHaveText(
      'Select at least one role, or choose another option.',
    )
    await choose(catalog, 'All my roles')
    await submit.click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'I have saved it' })
      .click()
    await expect(page).toHaveURL(/\/credentials$/)

    await main.getByRole('link', { name: '+ Create token' }).click()
    await main.getByLabel('Token name').fill(taken)
    await main.getByRole('button', { name: 'Create token' }).click()
    await expect(main.getByRole('alert')).toHaveText(
      'You already have a token with that name.',
    )
  })

  test('shows what a token follows when it takes all roles', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/credentials/new')
    const main = page.getByRole('main')
    await main.getByLabel('Token name').fill(`${name}-all`)
    await choose(await api(main, 'Catalog'), 'All my roles')
    await main.getByRole('button', { name: 'Create token' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'I have saved it' })
      .click()

    const row = main.getByRole('row', { name: new RegExp(`${name}-all`) })
    await expect(row).toContainText('all your roles')
  })
})
