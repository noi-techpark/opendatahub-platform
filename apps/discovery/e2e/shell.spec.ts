import { expect, test } from '@playwright/test'

test.describe('discovery on the site frame, signed in', () => {
  test('logs in at Keycloak, returns to the page, and offers the avatar menu', async ({
    page,
  }) => {
    await page.goto('/datasets')
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)

    await page.getByLabel('Username or email').fill('editor')
    await page.getByLabel('Password', { exact: true }).fill('editor')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/datasets/)
    const avatar = page.getByRole('button', { name: /Account: Edda Editor/ })
    await expect(avatar).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log in' })).toHaveCount(0)

    await avatar.click()
    const menu = page.getByRole('menu')
    await expect(
      menu.getByRole('menuitem', { name: 'Profile' }),
    ).toHaveAttribute('href', /console\.localhost:8800\/profile$/)
    await menu.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })

  test('sends Register to the registration page of Keycloak', async ({
    page,
  }) => {
    await page.goto('/datasets')
    await page.getByRole('button', { name: 'Register' }).click()
    await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)
    await expect(
      page.getByRole('heading', { name: 'Create your account' }),
    ).toBeVisible()
  })
})
