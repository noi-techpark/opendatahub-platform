import { expect, test, type Page } from '@playwright/test'

async function signInAtKeycloak(page: Page, persona: string) {
  await page.getByLabel('Username or email').fill(persona)
  await page.getByLabel('Password', { exact: true }).fill(persona)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test.describe('the console on the local ecosystem', () => {
  test('sends a visitor to sign in, then shows their name, tools and the badge', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/auth\.localhost:8800\/auth\/realms\/noi/)

    await signInAtKeycloak(page, 'editor')

    await expect(page).toHaveURL(/console\.localhost:8800\/$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Welcome, Edda Editor' }),
    ).toBeVisible()
    await expect(page.getByTestId('user-name')).toHaveText('Edda Editor')
    await expect(page.getByTestId('environment-badge')).toHaveText(/^local$/i)
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Catalog backoffice' }),
    ).toHaveAttribute('href', /backoffice\.localhost:8800\/catalog/)
  })

  test('opens the user menu and signs out of Keycloak as well', async ({
    page,
  }) => {
    await page.goto('/')
    await signInAtKeycloak(page, 'editor')
    await expect(page.getByTestId('user-name')).toHaveText('Edda Editor')

    await page.getByRole('button', { name: 'User menu' }).click()
    await expect(
      page.getByRole('menuitem', { name: 'Catalog backoffice' }),
    ).toBeVisible()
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
      page.getByRole('heading', { level: 1, name: 'Welcome, Una User' }),
    ).toBeVisible()
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/v1/me/preferences') &&
        response.request().method() === 'PUT',
    )
    await page.getByLabel('Language').selectOption('it')
    expect((await saved).ok()).toBe(true)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Benvenuto, Una User' }),
    ).toBeVisible()

    const other = await browser.newContext()
    const second = await other.newPage()
    try {
      await second.goto('/')
      await signInAtKeycloak(second, 'user')
      await expect(
        second.getByRole('heading', { level: 1, name: 'Benvenuto, Una User' }),
      ).toBeVisible()
    } finally {
      await second.getByLabel('Lingua').selectOption('en')
      await expect(
        second.getByRole('heading', { level: 1, name: 'Welcome, Una User' }),
      ).toBeVisible()
      await other.close()
    }
  })

  test('runs under its Content-Security-Policy without a violation', async ({
    page,
  }) => {
    const violations: string[] = []
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        ;(window as { __csp?: string[] }).__csp ??= []
        ;(window as { __csp?: string[] }).__csp!.push(
          `${event.violatedDirective} ${event.blockedURI}`,
        )
      })
    })
    page.on('console', (message) => {
      if (/Content.Security.Policy/i.test(message.text())) {
        violations.push(message.text())
      }
    })
    await page.goto('/')
    await signInAtKeycloak(page, 'editor')
    await expect(page.getByTestId('user-name')).toHaveText('Edda Editor')
    await page.getByRole('button', { name: 'User menu' }).click()
    await expect(
      page.getByRole('menuitem', { name: 'Catalog backoffice' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')

    const reported = await page.evaluate(
      () => (window as { __csp?: string[] }).__csp ?? [],
    )
    expect([...violations, ...reported]).toEqual([])
  })

  test('answers 404 for a missing file instead of the shell', async ({
    request,
  }) => {
    for (const path of ['/favicon.ico', '/foo.js', '/assets/missing.css']) {
      expect((await request.get(path)).status(), path).toBe(404)
    }
    for (const path of [
      '/some/route',
      '/distributions/parking-stations.bolzano.inventory',
    ]) {
      const shell = await request.get(path)
      expect(shell.status(), path).toBe(200)
      expect(await shell.text(), path).toContain('<div id="app">')
    }
    const shell = await request.get('/some/route')
    expect(shell.headers()['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    )
  })

  test('shows the not-found page for an unknown path', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeVisible()
    await expect(page.getByTestId('environment-badge')).toHaveText(/^local$/i)
  })

  test('serves robots.txt that disallows everything outside production', async ({
    request,
  }) => {
    const response = await request.get('/robots.txt')
    expect(await response.text()).toBe('User-agent: *\nDisallow: /\n')
  })
})
