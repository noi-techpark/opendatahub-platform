import { expect, test, type Page } from '@playwright/test'

// The app where the person signs in first; any app of the domain that asks for a session will do.
const consoleUrl = process.env.CONSOLE_URL ?? 'http://console.localhost:8800'

async function signInAtConsole(page: Page, persona: string) {
  await page.goto(consoleUrl)
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(`^${consoleUrl}/`))
  await expect(
    page.getByRole('button', { name: /^Account:/ }).first(),
  ).toBeVisible()
}

// The page itself being loaded, not the hidden frame and not the router changing the address.
function pageLoads(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      urls.push(request.url())
    }
  })
  return urls
}

test.describe('single sign-on', () => {
  test('a person signed in at the console is signed in in discovery without a click or a page change', async ({
    page,
  }) => {
    await signInAtConsole(page, 'editor')
    const loads = pageLoads(page)
    await page.goto('/')
    await expect(
      page.getByRole('button', { name: /Account: Edda Editor/ }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log in' })).toHaveCount(0)
    expect(loads).toEqual([new URL('/', page.url()).href])
  })

  test('a visitor with no session sees the anonymous page and is never taken to Keycloak', async ({
    page,
  }) => {
    const loads = pageLoads(page)
    const answered = page.waitForResponse(/\/silent-check-sso\.html/)
    await page.goto('/')
    await answered
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Register' })).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    expect(loads).toEqual([new URL('/', page.url()).href])
  })
})
