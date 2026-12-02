import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { links } from './dashboard-support.ts'
import { signInAtKeycloak } from './support.ts'

/** An app of the same image that runs without store widgets. */
const switchedOffApp =
  process.env.DISCOVERY_URL ?? 'http://discovery.localhost:8800'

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

  test('caches a hashed file for a year only when it exists, a missing one not at all, and the shell never without revalidation', async ({
    request,
  }) => {
    const shell = await (await request.get('/')).text()
    const asset = shell.match(/\/assets\/[^"]+\.js/)?.[0]
    expect(asset).toBeDefined()
    const found = await request.get(asset!)
    expect(found.status(), asset).toBe(200)
    expect(found.headers()['cache-control'], asset).toBe(
      'public, max-age=31536000, immutable',
    )
    for (const path of [
      '/assets/missing.js',
      '/widgets/odh-unknown@1.0.0.js',
    ]) {
      const missing = await request.get(path)
      expect(missing.status(), path).toBe(404)
      expect(missing.headers()['cache-control'], path).toBe('no-store')
    }
    for (const path of ['/', '/some/route', '/index.html', '/widget-host/']) {
      const page = await request.get(path)
      expect(page.status(), path).toBe(200)
      expect(page.headers()['cache-control'], path).toBe('no-cache')
    }
  })

  test('serves robots.txt that disallows everything outside production', async ({
    request,
  }) => {
    const response = await request.get('/robots.txt')
    expect(await response.text()).toBe('User-agent: *\nDisallow: /\n')
  })

  test('serves each widget the console hosts under an immutable path, byte for byte what the catalogue pins', async ({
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
        url?: string
        integrity?: string
        store?: boolean
      }[]
    }
    // The map is a widget of the webcomponent store: the catalogue names no file for it.
    const hosted = catalogue.widgets.filter((widget) => !widget.store)
    expect(hosted.length).toBeGreaterThan(0)
    expect(catalogue.widgets.filter((w) => w.store).map((w) => w.tag)).toEqual([
      'odh-map-view',
    ])
    for (const widget of hosted as Required<(typeof hosted)[number]>[]) {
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
    // The one pinned file, not the store: a source with a path matches that file only.
    expect(policy).toMatch(
      /script-src 'self' http:\/\/webcomponents\.localhost:8800\/dist\/[^/\s;]+\/[^/\s;]+\/odh-map-view\.js;/,
    )
    expect(policy).toContain("worker-src 'self' blob:")
    expect(policy).toContain('https://*.opendatahub.com')
    expect(policy).toContain('https://tiles.openfreemap.org')
    expect(policy).not.toContain('unsafe-inline')
    expect(policy).not.toContain('unsafe-eval')
  })

  test('runs the map element of the store, its worker included, under the policy', async ({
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
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.scripts, (script) => script.src),
        ),
      )
      .toContainEqual(
        expect.stringMatching(
          /^http:\/\/webcomponents\.localhost:8800\/dist\/[^/]+\/[^/]+\/odh-map-view\.js$/,
        ),
      )
    await page.waitForTimeout(1500)
    const reported = await page.evaluate(
      () => (window as { __csp?: string[] }).__csp ?? [],
    )
    expect([...violations, ...reported]).toEqual([])
  })

  test('serves the widget host with its own sandboxing policy, framed by the console only', async ({
    request,
  }) => {
    const response = await request.get('/widget-host/')
    expect(response.status()).toBe(200)
    const headers = response.headers()
    const policy = headers['content-security-policy']!
    expect(policy).toContain('sandbox allow-scripts')
    expect(policy).not.toContain('allow-same-origin')
    expect(policy).toContain('frame-ancestors http://console.localhost:8800')
    expect(policy).toContain(
      'script-src http://console.localhost:8800/widget-host/host.js http://webcomponents.localhost:8800;',
    )
    expect(policy).not.toContain('*.')
    expect(headers['x-frame-options']).toBeUndefined()
    const script = await request.get('/widget-host/host.js')
    expect(script.headers()['access-control-allow-origin']).toBe('*')
    expect(await script.text()).not.toMatch(/\bimport\b/)
  })

  test('answers 404 under the widget host for a missing file, and for the path without its slash', async ({
    request,
  }) => {
    for (const path of ['/widget-host/missing.js', '/widget-host']) {
      const response = await request.get(path)
      expect(response.status(), path).toBe(404)
      expect(response.headers()['x-content-type-options'], path).toBe('nosniff')
      expect(await response.text(), path).not.toContain('<div id="app">')
    }
  })

  // Discovery is the same image with the switch off, as production runs the console.
  test('answers 404 with nosniff for the widget host where store widgets are off', async ({
    request,
  }) => {
    for (const path of [
      '/widget-host/',
      '/widget-host/host.js',
      '/widget-host',
    ]) {
      const response = await request.get(`${switchedOffApp}${path}`)
      expect(response.status(), path).toBe(404)
      expect(response.headers()['x-content-type-options'], path).toBe('nosniff')
      expect(
        response.headers()['content-security-policy'],
        path,
      ).toBeUndefined()
    }
  })

  test('frames the widget host and reads the store API, but runs no store script itself', async ({
    request,
  }) => {
    const policy = (await request.get('/some/route')).headers()[
      'content-security-policy'
    ]!
    expect(policy).toMatch(/frame-src [^;]*http:\/\/console\.localhost:8800/)
    expect(policy).toMatch(
      /connect-src [^;]*http:\/\/webcomponents\.localhost:8800/,
    )
    expect(policy).not.toMatch(
      /script-src [^;]*http:\/\/webcomponents\.localhost:8800[;\s]/,
    )
  })
})
