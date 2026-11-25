import { expect, test } from '@playwright/test'
import { signInAtKeycloak } from './support.ts'

// What only the nginx image of the app does; the Vite dev server serves none of it.
test.describe('the console image', () => {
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
    await expect(
      page.getByRole('button', { name: 'Account: Edda Editor' }),
    ).toBeVisible()
    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Overview' }).click()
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

  test('serves robots.txt that disallows everything outside production', async ({
    request,
  }) => {
    const response = await request.get('/robots.txt')
    expect(await response.text()).toBe('User-agent: *\nDisallow: /\n')
  })
})
