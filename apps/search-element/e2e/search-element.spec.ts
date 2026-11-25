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
})
