import { expect, test } from '@playwright/test'
import { signInAtKeycloak, withLanguages } from './support.ts'
import { pick } from './select.ts'

test.describe('the console on the local ecosystem', () => {
  withLanguages(test, ['editor', 'user'])

  test('sends a visitor to sign in, then shows their name, tools and the badge', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)

    await signInAtKeycloak(page, 'editor')

    await expect(page).toHaveURL(/\/$/)
    await expect(page).not.toHaveURL(/auth\.localhost/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Welcome back, Edda' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Account: Edda Editor' }),
    ).toBeVisible()
    await expect(page.getByTestId('environment-badge')).toHaveText(/local$/i)
    await expect(
      page
        .getByRole('main')
        .getByRole('link', { name: 'Open Catalog backoffice' }),
    ).toHaveAttribute('href', /backoffice\.localhost:8800\/catalog/)
  })

  test('signs out of Keycloak as well', async ({ page }) => {
    await page.goto('/')
    await signInAtKeycloak(page, 'editor')
    await expect(
      page.getByRole('button', { name: 'Account: Edda Editor' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Account: Edda Editor' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()

    // The Keycloak session ended too, so the private area asks for a sign-in instead of
    // resuming one.
    await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)
    await expect(page.getByLabel('Username or email')).toBeVisible()
  })

  test('keeps the language a person chose in IAM, across browsers', async ({
    browser,
    page,
  }) => {
    await page.goto('/')
    await signInAtKeycloak(page, 'user')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Welcome back, Una' }),
    ).toBeVisible()
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/v1/me/preferences') &&
        response.request().method() === 'PUT',
    )
    await pick(page.getByLabel('Language'), 'it')
    expect((await saved).ok()).toBe(true)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bentornato, Una' }),
    ).toBeVisible()

    const other = await browser.newContext()
    const second = await other.newPage()
    try {
      await second.goto('/')
      await signInAtKeycloak(second, 'user')
      await expect(
        second.getByRole('heading', { level: 1, name: 'Bentornato, Una' }),
      ).toBeVisible()
    } finally {
      await pick(second.getByLabel('Lingua'), 'en')
      await expect(
        second.getByRole('heading', { level: 1, name: 'Welcome back, Una' }),
      ).toBeVisible()
      await other.close()
    }
  })

  test('shows the not-found page for an unknown path', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeVisible()
    await expect(page.getByTestId('environment-badge')).toHaveText(/local$/i)
  })
})
