import { expect, test, type Locator, type Page } from '@playwright/test'
import { signInAs } from './support.ts'

const prefix = 'e2e-'
const name = `${prefix}${Date.now()}`

// Tokens belong to the person, so these specs share one persona and run one after the other.
test.describe.configure({ mode: 'serial' })

// The radios and boxes are drawn by their labels, which is what a person clicks.
async function choose(group: Locator, label: string) {
  await group.getByText(label, { exact: true }).click()
}

async function revokeAll(page: Page) {
  await page.goto('/tokens')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible()
  for (;;) {
    const mine = main.getByRole('button', {
      name: new RegExp(`^Revoke ${prefix}`),
    })
    if ((await mine.count()) === 0) return
    await mine.first().click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Revoke token' })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
}

test.describe('personal API tokens', () => {
  test.afterEach(async ({ page }) => {
    await revokeAll(page)
  })

  test('creates a token, shows its value once and revokes it', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/tokens')
    const main = page.getByRole('main')
    await expect(main.getByText('You have no tokens yet.')).toBeVisible()
    await main.getByRole('link', { name: 'New token' }).click()
    await expect(page).toHaveURL(/\/tokens\/new$/)

    await main.getByLabel('Token name').fill(name)
    await main.getByLabel('Expires after').selectOption('30')
    const catalog = main.getByRole('group', { name: 'Catalog' })
    await choose(catalog, 'Only the roles I select')
    await choose(catalog, 'catalog-editor')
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
    await expect(page).toHaveURL(/\/tokens$/)
    await expect(page.getByText(secret)).toHaveCount(0)

    const table = main.getByRole('table', { name: 'Your API tokens' })
    const row = table.getByRole('row', { name: new RegExp(name) })
    await expect(row).toContainText('Catalog')
    await expect(row).toContainText('catalog-editor')
    await expect(row).toContainText('Never')

    await row.getByRole('button', { name: `Revoke ${name}` }).click()
    const confirm = page.getByRole('dialog', { name: 'Revoke this token?' })
    await expect(confirm).toContainText(name)
    await confirm.getByRole('button', { name: 'Revoke token' }).click()
    await expect(confirm).toBeHidden()
    await expect(main.getByText(name)).toHaveCount(0)
  })

  test('refuses an empty name, a name already taken and a selection of no role', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/tokens/new')
    const main = page.getByRole('main')
    const submit = main.getByRole('button', { name: 'Create token' })
    await expect(submit).toBeVisible()

    await submit.click()
    await expect(main.getByRole('alert')).toHaveText('Give the token a name.')

    const taken = `${name}-taken`
    await main.getByLabel('Token name').fill(taken)
    const catalog = main.getByRole('group', { name: 'Catalog' })
    await choose(catalog, 'Only the roles I select')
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
    await expect(page).toHaveURL(/\/tokens$/)

    await page
      .getByRole('main')
      .getByRole('link', { name: 'New token' })
      .click()
    await main.getByLabel('Token name').fill(taken)
    await main.getByRole('button', { name: 'Create token' }).click()
    await expect(main.getByRole('alert')).toHaveText(
      'You already have a token with that name.',
    )
  })

  test('shows what a token follows when it takes all roles', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/tokens/new')
    const main = page.getByRole('main')
    await main.getByLabel('Token name').fill(`${name}-all`)
    await choose(main.getByRole('group', { name: 'Catalog' }), 'All my roles')
    await main.getByRole('button', { name: 'Create token' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'I have saved it' })
      .click()

    const row = main.getByRole('row', { name: new RegExp(`${name}-all`) })
    await expect(row).toContainText('follows all your roles')
  })
})
