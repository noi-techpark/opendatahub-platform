import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'

// A distribution of the local catalog with an analysed schema, some of its fields without data.
const schemaPath = '/distributions/parking-stations.a22.timeseries/schema'

const rowsOf = (page: import('@playwright/test').Page) =>
  page
    .getByRole('table', { name: 'Fields of the distribution' })
    .getByRole('row')

test.describe('the schema tab', () => {
  test('shows the fields as an expanded tree, with the counts and the filters in the URL', async ({
    page,
  }) => {
    await page.goto(schemaPath)
    await expect(page.getByText(/\d+ fields · \d+ with data/)).toBeVisible()
    const before = await rowsOf(page).count()
    expect(before).toBeGreaterThan(5)
    await page.getByLabel('Find a field').fill('mvalue')
    await expect(page).toHaveURL(/q=mvalue/)
    await expect(page.locator('mark').first()).toBeVisible()
    await page.getByLabel('Find a field').fill('')
    const hide = page.getByLabel(/^Hide \d+ fields? without data/)
    if (await hide.count()) {
      await page
        .locator('label', { hasText: /^Hide \d+ fields? without data/ })
        .click()
      await expect(page).toHaveURL(/empty=hide/)
      expect(await rowsOf(page).count()).toBeLessThan(before)
    }
  })

  test('opens a field from the details button, writes it into the URL, and a reload opens it again', async ({
    page,
  }) => {
    await page.goto(schemaPath)
    await page.getByRole('button', { name: /^Details for _timestamp/ }).click()
    await expect(page).toHaveURL(/field=_timestamp/)
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
    await page.reload()
    await expect(
      page.getByRole('button', {
        name: /^Details for _timestamp/,
        expanded: true,
      }),
    ).toBeVisible()
    await scan(page, 'schema-tab')
  })

  test('the overview has one line about the dictionary and a link to this tab', async ({
    page,
  }) => {
    await page.goto('/distributions/parking-stations.a22.timeseries')
    const section = page.locator('section[aria-labelledby="dictionary"]')
    await expect(section).toContainText(/\d+ fields, \d+ with data/)
    await section.getByRole('link', { name: /Open Schema tab/ }).click()
    await expect(page).toHaveURL(/\/schema$/)
  })
})

test.describe('the schema tab on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('fits the screen', async ({ page }) => {
    await page.goto(schemaPath)
    await expect(page.getByText(/\d+ fields · \d+ with data/)).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false)
    await scan(page, 'schema-tab-phone')
  })
})
