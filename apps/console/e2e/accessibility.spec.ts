import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'
import { signInAs, withLanguages } from './support.ts'

test.describe('accessibility of the private area', () => {
  withLanguages(test, ['editor', 'bob'])

  test('the overview, the profile and the credentials of a person with access', async ({
    page,
  }) => {
    await signInAs(page, 'editor')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'overview')

    await page.goto('/profile')
    await expect(
      page.getByRole('main').getByLabel('Username', { exact: true }),
    ).toHaveValue('editor')
    await scan(page, 'profile')

    await page.goto('/credentials')
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible()
    await scan(page, 'credentials')

    await page.goto('/credentials/new')
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1 }),
    ).toBeVisible()
    await scan(page, 'credentials-new')
  })

  test('the first-access page and the not-found page', async ({ page }) => {
    await signInAs(page, 'bob', '/first-access')
    await expect(
      page.getByRole('dialog', { name: 'Welcome to Open Data Hub' }),
    ).toBeVisible()
    await scan(page, 'first-access')

    await page.goto('/no/such/page')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Page not found',
    )
    await scan(page, 'not-found')
  })

  test('the avatar menu', async ({ page }) => {
    await signInAs(page, 'editor')
    await page.getByRole('button', { name: /Account: Edda Editor/ }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await scan(page, 'avatar-menu')
  })

  test('the sidebar drawer on a narrow screen', async ({ page }) => {
    await signInAs(page, 'editor')
    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByRole('button', { name: 'Dashboard' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'sidebar-drawer')
  })
})
