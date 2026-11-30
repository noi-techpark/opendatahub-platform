import { expect, test, type Page } from '@playwright/test'
import { signInAs, withLanguages } from './support.ts'
import { expectPicked, pick } from './select.ts'

test.describe('the private area', () => {
  withLanguages(test, ['anna', 'bob', 'editor', 'pipeline-viewer'])

  test('welcomes a person with access, with their tools and the roles IAM reports', async ({
    page,
  }) => {
    await signInAs(page, 'anna')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 1, name: 'Welcome back, Anna' }),
    ).toBeVisible()
    await expect(
      main.getByRole('link', { name: 'Open Parking control tower' }),
    ).toHaveAttribute('href', /^https?:\/\//)
    const sidebar = page.getByRole('navigation', { name: 'Account' })
    await expect(
      sidebar.getByRole('link', { name: 'Parking control tower' }),
    ).toHaveAttribute('href', /^https?:\/\//)
    await expect(main.getByText('3 APIs')).toBeVisible()
    await expect(main.getByText(/usage|later/i)).toHaveCount(0)
  })

  test('has no card of roles on the credentials page, only the tokens', async ({
    page,
  }) => {
    await signInAs(page, 'anna', '/credentials')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 2, name: 'Tokens' }),
    ).toBeVisible()
    await expect(main.getByRole('region', { name: 'Access' })).toHaveCount(0)
  })

  test('points a person without a role to the first-access page', async ({
    page,
  }) => {
    await signInAs(page, 'bob')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('link', { name: 'Open Data Browser' }),
    ).toBeVisible()
    await main
      .getByRole('link', { name: 'New here? See what you can do.' })
      .click()
    await expect(page).toHaveURL(/\/first-access$/)
    const dialog = page.getByRole('dialog', {
      name: 'Welcome to Open Data Hub',
    })
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: /Choose your language/ }),
    ).toBeVisible()
  })

  test('has only the sidebar items that exist, and the mockup footer', async ({
    page,
  }) => {
    await signInAs(page, 'editor')
    const sidebar = page.getByRole('navigation', { name: 'Account' })
    await expect(
      sidebar.getByRole('link', { name: 'Overview' }),
    ).toHaveAttribute('aria-current', 'page')
    for (const present of ['Data Browser', 'Profile', 'Credentials & tokens']) {
      await expect(sidebar.getByRole('link', { name: present })).toBeVisible()
    }
    await expect(sidebar.getByText(/later/i)).toHaveCount(0)
    for (const missing of [
      'Bookmarks',
      'Notifications',
      'Webhooks',
      'Requests',
    ]) {
      await expect(sidebar.getByText(missing)).toHaveCount(0)
    }
    await expect(
      sidebar.getByRole('link', { name: 'Documentation' }),
    ).toHaveAttribute('href', /docs\.opendatahub\.com/)
    await expect(
      sidebar.getByRole('link', { name: 'Send a request' }),
    ).toHaveAttribute(
      'href',
      /^mailto:help@opendatahub\.com\?subject=Open%20Data%20Hub%20request$/,
    )
    await expect(
      sidebar.getByRole('link', { name: 'help@opendatahub.com' }),
    ).toHaveAttribute('href', 'mailto:help@opendatahub.com')
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Send a request' }),
    ).toHaveAttribute('href', /^mailto:help@opendatahub\.com/)
  })

  test('moves between the sections without a page load', async ({ page }) => {
    await signInAs(page, 'editor')
    const sidebar = page.getByRole('navigation', { name: 'Account' })
    await page.evaluate(() => {
      ;(window as { __stays?: boolean }).__stays = true
    })

    await sidebar.getByRole('link', { name: 'Profile' }).click()
    await expect(page).toHaveURL(/\/profile$/)
    await sidebar.getByRole('link', { name: 'Credentials & tokens' }).click()
    await expect(page).toHaveURL(/\/credentials$/)
    await expect(
      sidebar.getByRole('link', { name: 'Credentials & tokens' }),
    ).toHaveAttribute('aria-current', 'page')

    expect(
      await page.evaluate(() => (window as { __stays?: boolean }).__stays),
    ).toBe(true)
  })

  test('opens the sidebar in a drawer on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await signInAs(page, 'editor')
    await page.getByRole('button', { name: 'Overview' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('link', { name: 'Profile' }).click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(dialog).toBeHidden()
  })

  test('has the avatar as a menu with the profile and sign-out, routed inside the console', async ({
    page,
  }) => {
    await signInAs(page, 'editor')
    const avatar = page.getByRole('button', { name: 'Account: Edda Editor' })
    await expect(avatar).toBeVisible()
    await page.evaluate(() => {
      ;(window as { __stays?: boolean }).__stays = true
    })
    await avatar.click()
    const menu = page.getByRole('menu')
    await expect(menu.getByText('Edda Editor')).toBeVisible()
    await menu.getByRole('menuitem', { name: 'Profile' }).click()
    await expect(page).toHaveURL(/\/profile$/)
    expect(
      await page.evaluate(() => (window as { __stays?: boolean }).__stays),
    ).toBe(true)
  })

  test('shows the profile as IAM holds it and names no sign-in backend', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/profile')
    const main = page.getByRole('main')
    await expect(
      main.getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeVisible()
    await expect(main.getByLabel('First name')).toHaveValue('Edda')
    await expect(main.getByLabel('Last name')).toHaveValue('Editor')
    await expect(main.getByTestId('current-email')).toHaveText(
      'editor@example.com',
    )
    await expect(main.getByLabel('Username')).toHaveValue('editor')
    await expect(main.getByLabel('Username')).toHaveJSProperty('readOnly', true)
    await expect(main.getByText(/keycloak/i)).toHaveCount(0)
    await expect(main.getByRole('link')).toHaveCount(0)
  })

  test('saves the language chosen in the profile to IAM and restores it', async ({
    browser,
    page,
  }) => {
    const saved = (on: Page) =>
      on.waitForResponse(
        (response) =>
          response.url().endsWith('/v1/me/preferences') &&
          response.request().method() === 'PUT',
      )

    await signInAs(page, 'pipeline-viewer', '/profile')
    const main = page.getByRole('main')
    const language = main.getByRole('combobox', { disabled: false })
    await expect(main.getByLabel('Username', { exact: true })).toHaveValue(
      'pipeline-viewer',
    )
    await expect(
      main.getByRole('heading', { level: 1, name: 'Profile' }),
    ).toBeVisible()

    const changed = saved(page)
    await pick(language, 'de')
    expect((await changed).ok()).toBe(true)
    await expect(
      main.getByRole('heading', { level: 1, name: 'Profil' }),
    ).toBeVisible()

    const other = await browser.newContext()
    const second = await other.newPage()
    try {
      await signInAs(second, 'pipeline-viewer', '/profile')
      await expectPicked(
        second.getByRole('main').getByRole('combobox', { disabled: false }),
        'de',
      )
    } finally {
      const restored = saved(second)
      await pick(
        second.getByRole('main').getByRole('combobox', { disabled: false }),
        'en',
      )
      expect((await restored).ok()).toBe(true)
      await expect(
        second.getByRole('heading', { level: 1, name: 'Profile' }),
      ).toBeVisible()
      await other.close()
    }
  })

  test('sends the old settings and tokens paths to their new pages', async ({
    page,
  }) => {
    await signInAs(page, 'editor', '/settings')
    await expect(page).toHaveURL(/\/profile$/)
    await page.goto('/tokens')
    await expect(page).toHaveURL(/\/credentials$/)
  })
})
