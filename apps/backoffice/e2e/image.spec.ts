import { expect, test } from '@playwright/test'
import { openAs, writer } from './support.ts'

// What only the nginx image of the app does; the dev server and `vite preview` serve none of it.
test.describe('the backoffice image', () => {
  test('runs the code editors under its Content-Security-Policy without a violation', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        ;(window as { __csp?: string[] }).__csp ??= []
        ;(window as { __csp?: string[] }).__csp!.push(
          `${event.violatedDirective} ${event.blockedURI}`,
        )
      })
    })
    await openAs(
      page,
      writer,
      '/catalog/pipelines/scripts/content.geometry/edit',
    )
    await expect(
      page.locator('[data-test="code-editor"] .cm-content'),
    ).toBeVisible()
    // The editor's own stylesheet is applied: its gutter sits left of the text, not above it.
    const gutter = await page
      .locator('.cm-gutters')
      .evaluate((element) => getComputedStyle(element).position)
    expect(gutter).not.toBe('static')

    await page.goto('/catalog/pipelines/flows/content/edit')
    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    await page
      .getByRole('button', { name: 'More actions for the flow' })
      .click()
    await page.getByRole('menuitem', { name: 'Code' }).click()
    await expect(page.getByTestId('yaml-editor')).toBeVisible()

    const reported = await page.evaluate(
      () => (window as { __csp?: string[] }).__csp ?? [],
    )
    expect(reported).toEqual([])
  })

  test('answers 404 for a missing file instead of the shell', async ({
    request,
  }) => {
    for (const path of ['/favicon.ico', '/foo.js', '/assets/missing.css']) {
      expect((await request.get(path)).status(), path).toBe(404)
    }
    const shell = await request.get('/catalog/collections')
    expect(shell.status()).toBe(200)
    expect(await shell.text()).toContain('<div id="app">')
    expect(shell.headers()['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    )
  })

  test('gives every response its own style nonce, in the header and in the page', async ({
    request,
  }) => {
    const nonces = new Set<string>()
    for (const path of ['/catalog/collections', '/catalog/tools']) {
      const response = await request.get(path)
      const policy = response.headers()['content-security-policy'] ?? ''
      const nonce = /style-src 'self' 'nonce-([0-9a-f]+)'/.exec(policy)?.[1]
      expect(nonce, path).toBeTruthy()
      expect(await response.text()).toContain(
        `<meta name="csp-nonce" content="${nonce}">`,
      )
      nonces.add(nonce!)
    }
    expect(nonces.size).toBe(2)
  })

  test('serves robots.txt that disallows everything', async ({ request }) => {
    const response = await request.get('/robots.txt')
    expect(await response.text()).toBe('User-agent: *\nDisallow: /\n')
  })
})
