import { expect, test } from '@playwright/test'

test('runs under its Content-Security-Policy, map dialog included, without a violation', async ({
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
  await expect(page.locator('p[aria-live="polite"]')).toContainText('datasets')
  await page.getByRole('button', { name: 'Filter by area' }).click()
  await expect(page.getByRole('dialog').locator('canvas').first()).toBeVisible()
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  const reported = await page.evaluate(
    () => (window as { __csp?: string[] }).__csp ?? [],
  )
  expect([...violations, ...reported]).toEqual([])
})

test('serves the shell for a dotted distribution id, even one that ends like a file name', async ({
  request,
}) => {
  for (const path of [
    '/distributions/parking-stations.bolzano.inventory',
    '/distributions/parking-stations.bolzano.json',
    '/distributions/x.y.xml/schema',
    '/datasets/some.dataset.txt',
  ]) {
    const shell = await request.get(path)
    expect(shell.status(), path).toBe(200)
    expect(await shell.text(), path).toContain('<div id="app">')
  }
})

test('serves the module worker of the map as JavaScript, so the map starts', async ({
  page,
}) => {
  const worker = page.waitForResponse(/maplibre-gl-worker-.*\.mjs$/)
  await page.goto('/')
  await page.getByRole('button', { name: 'Filter by area' }).click()
  const response = await worker
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/javascript/)
})

test('lets only its own origin frame the single sign-on check page, and lets the app page frame Keycloak and itself', async ({
  request,
}) => {
  const silent = await request.get('/silent-check-sso.html')
  expect(silent.status()).toBe(200)
  expect(silent.headers()['x-frame-options']).toBe('SAMEORIGIN')
  expect(silent.headers()['cache-control']).toBe('no-cache')
  expect(silent.headers()['content-security-policy']).toContain(
    "frame-ancestors 'self'",
  )
  const shell = await request.get('/')
  const policy = shell.headers()['content-security-policy']
  expect(policy).toContain("frame-ancestors 'none'")
  expect(policy).toMatch(/frame-src 'self' http:\/\/auth\.localhost:8800/)
})
