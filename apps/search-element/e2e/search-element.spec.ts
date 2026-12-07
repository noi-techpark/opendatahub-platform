import { expect, test, type Page } from '@playwright/test'

async function stubOrigins(page: Page, catalog: 'up' | 'down' = 'up') {
  await page.route('http://discovery.localhost:8800/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: 'discovery',
    }),
  )
  await page.route('http://console.localhost:8800/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: 'console' }),
  )
  for (const [list, total] of [
    ['collections', 37],
    ['datasets', 412],
  ] as const) {
    await page.route(`http://catalog.localhost:8800/v1/${list}*`, (route) =>
      catalog === 'up'
        ? route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: JSON.stringify({ items: [], total }),
          })
        : route.abort(),
    )
  }
}

test.describe('the odh-search element on its demo page', () => {
  test('shows the hero writings with the live count above the box', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#local')
    await expect(
      element.getByRole('heading', { name: 'Real data. Ready to use.' }),
    ).toBeVisible()
    await expect(
      element.getByText(/^37 collections and 412 datasets on mobility/),
    ).toBeVisible()
    await expect(element.getByRole('searchbox')).toBeVisible()
    await expect(element.getByRole('button', { name: 'Tourism' })).toHaveCount(
      0,
    )
    await expect(element.getByText(/Popular/)).toHaveCount(0)
  })

  test('paints its own full-width dark band on a plain white page, with or without the hero', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const viewport = page.viewportSize()!.width
    for (const id of ['#local', '#bare']) {
      const band = page.locator(`${id} .band`)
      await expect(band).toHaveCSS('background-color', 'rgb(0, 0, 0)')
      await expect(band).toHaveCSS('color', 'rgb(255, 255, 255)')
      const box = await band.boundingBox()
      expect(box!.x).toBe(0)
      expect(box!.width).toBe(viewport)
    }
    await expect(page.locator('#linked .band')).toHaveCSS(
      'background-color',
      'rgb(238, 242, 234)',
    )
  })

  test('covers its band with the background image under a veil of its colour', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const band = page.locator('#pictured .band')
    await expect(band).toHaveCSS('background-color', 'rgb(0, 0, 0)')
    await expect(band).toHaveCSS('background-size', 'cover')
    const image = await band.evaluate(
      (node) => getComputedStyle(node).backgroundImage,
    )
    expect(image).toMatch(
      /^linear-gradient\(.+\), url\("http:\/\/localhost:\d+\/demo-background\.svg"\)$/,
    )
    await expect(
      page.locator('#pictured').getByRole('heading', {
        name: 'Real data. Ready to use.',
      }),
    ).toBeVisible()
    await expect(page.locator('#local .band')).toHaveCSS(
      'background-image',
      'none',
    )
  })

  test('states the count without a number when the catalog is out of reach', async ({
    page,
  }) => {
    await stubOrigins(page, 'down')
    await page.goto('/demo.html')
    await expect(
      page.locator('#local').getByText(/^Collections on mobility/),
    ).toBeVisible()
  })

  test('with hide-hero shows the box alone', async ({ page }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#bare')
    await expect(element.getByRole('searchbox')).toBeVisible()
    await expect(element.getByRole('heading')).toHaveCount(0)
  })

  test('sends the visitor to the search at the root of discovery', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#local')
    await element.getByRole('searchbox').fill('hiking trails')
    await element.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page).toHaveURL(
      'http://discovery.localhost:8800/?q=hiking+trails',
    )
  })

  test('is usable with the keyboard alone', async ({ page }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    await page.locator('#local').getByRole('searchbox').focus()
    await page.keyboard.type('parking')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('http://discovery.localhost:8800/?q=parking')
  })

  test('shows the links the host asked for, and they navigate', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#links')
    await expect(element.getByRole('link')).toHaveText([
      'Collections',
      'API docs',
      'Console',
    ])
    const look = (name: string) =>
      element.getByRole('link', { name }).evaluate((link) => {
        const style = getComputedStyle(link)
        return [style.backgroundColor, style.color, style.borderTopLeftRadius]
      })
    expect(await look('Collections')).toEqual([
      'rgb(80, 116, 47)',
      'rgb(255, 255, 255)',
      '4px',
    ])
    expect(await look('API docs')).toEqual([
      'rgb(255, 255, 255)',
      'rgb(31, 33, 37)',
      '4px',
    ])
    await element.getByRole('link', { name: 'Console' }).click()
    await expect(page).toHaveURL('http://console.localhost:8800/')
  })

  test('hands the destination to the page when it takes the event', async ({
    page,
  }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#italian')
    await element.getByRole('searchbox').fill('parcheggi')
    await element.getByRole('button', { name: 'Cerca' }).click()
    await expect(page.locator('#log')).toHaveText(
      'Would open http://discovery.localhost:8800/?q=parcheggi',
    )
    await expect(page).toHaveURL(/demo\.html$/)
  })

  test('speaks Italian and counts in Italian', async ({ page }) => {
    await stubOrigins(page)
    await page.goto('/demo.html')
    const element = page.locator('#italian')
    await expect(
      element.getByRole('heading', { name: "Dati reali. Pronti all'uso." }),
    ).toBeVisible()
    await expect(
      element.getByText(/^37 raccolte e 412 dataset su mobilità/),
    ).toBeVisible()
  })

  test('does not scroll sideways at the width of a phone', async ({ page }) => {
    await stubOrigins(page)
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/demo.html')
    await expect(page.locator('#links').getByRole('link').first()).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test.describe('its state in the address of the page', () => {
    test('with url-prefix, writes the text, and a reload brings it back', async ({
      page,
    }) => {
      await stubOrigins(page)
      await page.goto('/demo.html?utm_source=mail')
      const element = page.locator('#linked')
      await element.getByRole('searchbox').fill('hiking')
      await expect
        .poll(() => new URL(page.url()).searchParams.get('s.q'))
        .toBe('hiking')
      expect(new URL(page.url()).searchParams.get('utm_source')).toBe('mail')

      await page.reload()
      await expect(element.getByRole('searchbox')).toHaveValue('hiking')

      await element.getByRole('searchbox').fill('')
      await expect
        .poll(() => new URL(page.url()).searchParams.get('s.q'))
        .toBeNull()
    })

    test('without url-prefix, leaves the address alone', async ({ page }) => {
      await stubOrigins(page)
      await page.goto('/demo.html')
      await page.locator('#local').getByRole('searchbox').fill('hiking')
      await page.waitForTimeout(600)
      expect(new URL(page.url()).search).toBe('')
    })
  })
})
