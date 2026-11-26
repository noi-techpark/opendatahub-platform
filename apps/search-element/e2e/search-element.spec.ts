import { expect, test } from '@playwright/test'

test.describe('the odh-search element on its demo page', () => {
  test('sends the visitor to discovery with the text and the category', async ({
    page,
  }) => {
    await page.route('http://discovery.localhost:8800/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: 'discovery',
      }),
    )
    await page.goto('/demo.html')
    const element = page.locator('#local')
    await element.getByRole('button', { name: 'Tourism' }).click()
    await element.getByRole('searchbox').fill('hiking trails')
    await element.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page).toHaveURL(
      'http://discovery.localhost:8800/datasets?q=hiking+trails&category=tourism',
    )
  })

  test('is usable with the keyboard alone', async ({ page }) => {
    await page.route('http://discovery.localhost:8800/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: 'discovery',
      }),
    )
    await page.goto('/demo.html')
    await page.locator('#local').getByRole('searchbox').focus()
    await page.keyboard.type('parking')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/datasets\?q=parking$/)
  })

  test('hands the destination to the page when it takes the event', async ({
    page,
  }) => {
    await page.goto('/demo.html')
    const element = page.locator('#italian')
    await element.getByRole('searchbox').fill('parcheggi')
    await element.getByRole('button', { name: 'Cerca' }).click()
    await expect(page.locator('#log')).toHaveText(
      'Would open http://discovery.localhost:8800/datasets?q=parcheggi',
    )
    await expect(page).toHaveURL(/demo\.html$/)
  })
  test.describe('its state in the address of the page', () => {
    test('with url-prefix, writes the text and the category, and Back and a reload bring them back', async ({
      page,
    }) => {
      await page.goto('/demo.html?utm_source=mail')
      const element = page.locator('#linked')
      await element.getByRole('button', { name: 'Tourism' }).click()
      await expect
        .poll(() => new URL(page.url()).searchParams.get('s.category'))
        .toBe('tourism')
      await element.getByRole('searchbox').fill('hiking')
      await expect
        .poll(() => new URL(page.url()).searchParams.get('s.q'))
        .toBe('hiking')
      expect(new URL(page.url()).searchParams.get('utm_source')).toBe('mail')

      await page.reload()
      await expect(element.getByRole('searchbox')).toHaveValue('hiking')
      await expect(
        element.getByRole('button', { name: 'Tourism' }),
      ).toHaveAttribute('aria-pressed', 'true')

      await element.getByRole('button', { name: 'Tourism' }).click()
      await expect
        .poll(() => new URL(page.url()).searchParams.get('s.category'))
        .toBeNull()
      await page.goBack()
      await expect(
        element.getByRole('button', { name: 'Tourism' }),
      ).toHaveAttribute('aria-pressed', 'true')
    })

    test('without url-prefix, leaves the address alone', async ({ page }) => {
      await page.goto('/demo.html')
      const element = page.locator('#local')
      await element.getByRole('button', { name: 'Tourism' }).click()
      await element.getByRole('searchbox').fill('hiking')
      await page.waitForTimeout(600)
      expect(new URL(page.url()).search).toBe('')
    })
  })
})
