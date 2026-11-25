import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { links } from './dashboard-support.ts'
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

  test('serves each widget under an immutable path, byte for byte what the catalogue pins', async ({
    request,
  }) => {
    const catalogue = JSON.parse(
      readFileSync(
        new URL('../src/dashboard/catalogue.generated.json', import.meta.url),
        'utf8',
      ),
    ) as {
      widgets: {
        tag: string
        version: string
        url: string
        integrity: string
      }[]
    }
    expect(catalogue.widgets.length).toBeGreaterThan(0)
    for (const widget of catalogue.widgets) {
      expect(widget.url).toBe(`/widgets/${widget.tag}@${widget.version}.js`)
      const response = await request.get(widget.url)
      expect(response.status(), widget.url).toBe(200)
      expect(response.headers()['cache-control']).toBe(
        'public, max-age=31536000, immutable',
      )
      expect(response.headers()['content-type']).toMatch(/javascript/)
      const hash = createHash('sha384')
        .update(await response.body())
        .digest('base64')
      expect(`sha384-${hash}`, widget.url).toBe(widget.integrity)
    }
    expect((await request.get('/widgets/odh-unknown@1.0.0.js')).status()).toBe(
      404,
    )
  })

  test('allows what the widgets need, and no more, in its Content-Security-Policy', async ({
    request,
  }) => {
    const policy = (await request.get('/some/route')).headers()[
      'content-security-policy'
    ]!
    expect(policy).toContain("script-src 'self'")
    expect(policy).toContain("worker-src 'self' blob:")
    expect(policy).toContain('https://mobility.api.opendatahub.com')
    expect(policy).toContain('https://tiles.openfreemap.org')
    expect(policy).not.toContain('unsafe-inline')
    expect(policy).not.toContain('unsafe-eval')
  })

  test('runs the map widget, its worker included, under the policy', async ({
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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.goto(links.map)
    await expect(
      page
        .getByRole('dialog', { name: 'Add a widget' })
        .getByRole('group', { name: 'Live preview' })
        .locator('odh-map-view canvas'),
    ).toBeVisible()
    await page.waitForTimeout(1500)
    const reported = await page.evaluate(
      () => (window as { __csp?: string[] }).__csp ?? [],
    )
    expect([...violations, ...reported]).toEqual([])
  })
})
