import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './support.ts'

test.describe('the private area', () => {
  test('lists the tools and the roles of a person with access', async ({
    page,
  }) => {
    await signInAs(page, 'anna')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 1, name: 'Welcome, Anna Pichler' }),
    ).toBeVisible()
    await expect(
      main.getByRole('link', { name: 'Parking control tower' }),
    ).toHaveAttribute('href', /^https?:\/\//)

    const access = main.getByRole('region', { name: 'Your access' })
    await expect(
      access.getByRole('heading', { level: 3, name: 'Parking control tower' }),
    ).toBeVisible()
    await expect(access.getByText('origin:A22')).toBeVisible()
    await expect(access.getByText('BDP_BLC')).toBeVisible()
  })

  test('points a person without a role to the first-access page', async ({
    page,
  }) => {
    await signInAs(page, 'bob')
    const main = page.getByRole('main')
    await expect(
      main.getByText('No tools are available to you yet.'),
    ).toBeVisible()
    await expect(
      main.getByText('You do not hold a role on any API yet.'),
    ).toBeVisible()

    await main
      .getByRole('link', { name: 'New here? See what you can do.' })
      .click()
    await expect(page).toHaveURL(/\/first-access$/)
    await expect(
      main.getByRole('heading', { level: 1, name: 'Welcome to OpenDataHub' }),
    ).toBeVisible()
    await expect(
      main.getByRole('link', { name: 'Choose your language' }),
    ).toBeVisible()
  })

  test('moves between the sections without a page load', async ({ page }) => {
    await signInAs(page, 'editor')
    const nav = page.getByRole('navigation', { name: 'Your account' })
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await page.evaluate(() => {
      ;(window as { __stays?: boolean }).__stays = true
    })

    await nav.getByRole('link', { name: 'Settings' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await nav.getByRole('link', { name: 'API tokens' }).click()
    await expect(page).toHaveURL(/\/tokens$/)
    await expect(nav.getByRole('link', { name: 'API tokens' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    expect(
      await page.evaluate(() => (window as { __stays?: boolean }).__stays),
    ).toBe(true)
  })

  test('shows the profile as IAM holds it and links to the account at Keycloak', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/settings')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible()
    await expect(main.getByText('Edda Editor')).toBeVisible()
    await expect(main.getByText('editor', { exact: true })).toBeVisible()
    await expect(
      main.getByRole('link', { name: 'Manage your account at Keycloak' }),
    ).toHaveAttribute(
      'href',
      /auth\.localhost:8800\/auth\/realms\/noi\/account$/,
    )
  })

  test('saves the language chosen in the settings to IAM and restores it', async ({
    browser,
    page,
  }) => {
    const saved = (on: Page) =>
      on.waitForResponse(
        (response) =>
          response.url().endsWith('/v1/me/preferences') &&
          response.request().method() === 'PUT',
      )

    await signInAs(page, 'pipeline-viewer', '/settings')
    const main = page.getByRole('main')
    const language = main.locator('select')
    await expect(
      main.getByText('pipeline-viewer', { exact: true }),
    ).toBeVisible()
    // A failed earlier run may have left another language in IAM; start from English.
    if ((await language.inputValue()) !== 'en') {
      const reset = saved(page)
      await language.selectOption('en')
      expect((await reset).ok()).toBe(true)
    }
    await expect(
      main.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible()

    const changed = saved(page)
    await language.selectOption('de')
    expect((await changed).ok()).toBe(true)
    await expect(
      main.getByRole('heading', { level: 1, name: 'Einstellungen' }),
    ).toBeVisible()

    const other = await browser.newContext()
    const second = await other.newPage()
    try {
      await signInAs(second, 'pipeline-viewer', '/settings')
      await expect(second.getByRole('main').locator('select')).toHaveValue('de')
    } finally {
      const restored = saved(second)
      await second.getByRole('main').locator('select').selectOption('en')
      expect((await restored).ok()).toBe(true)
      await expect(
        second.getByRole('heading', { level: 1, name: 'Settings' }),
      ).toBeVisible()
      await other.close()
    }
  })
})
