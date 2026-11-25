import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'

const dottedId = 'parking-stations.inventory'

test.describe('accessibility of the public catalog', () => {
  test('the home page and the search', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'home')

    await page.goto('/datasets')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search')
  })

  test('the search with a filter, an active chip and the German texts', async ({
    page,
  }) => {
    await page.goto('/datasets?category=mobility&sort=title')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search-filtered')

    await page.getByLabel('Language').selectOption('de')
    await expect(page.getByRole('heading', { name: 'Kategorie' })).toBeVisible()
    await scan(page, 'search-de')
  })

  test('the area dialog, with its coordinates form', async ({ page }) => {
    await page.goto('/datasets')
    await page.getByRole('button', { name: 'Filter by area' }).click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByRole('button', { name: 'Draw polygon' }),
    ).toBeEnabled()
    await scan(page, 'area-dialog')

    await dialog.getByText('Enter coordinates').click()
    await expect(dialog.getByLabel('West')).toBeVisible()
    await scan(page, 'area-coordinates')
  })

  test('a dataset and its distribution', async ({ page }) => {
    await page.goto('/datasets/parking-stations')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'dataset')

    await page.goto(`/distributions/${dottedId}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'distribution')

    await page.goto(`/distributions/${dottedId}/schema`)
    await expect(page.getByRole('heading', { name: 'Schema' })).toBeVisible()
    await scan(page, 'schema')
  })

  test('the not-found page', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'not-found')
  })

  test('the narrow screen with the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/datasets')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search-narrow')
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'menu-narrow')
  })

  test('keyboard users reach the content and the area controls', async ({
    page,
  }) => {
    await page.goto('/datasets')
    await page.keyboard.press('Tab')
    await expect(
      page.getByRole('link', { name: 'Skip to content' }),
    ).toBeFocused()
    await page.keyboard.press('Enter')

    const area = page.getByRole('button', { name: 'Filter by area' })
    await area.focus()
    await page.keyboard.press('Enter')
    const polygon = page
      .getByRole('dialog')
      .getByRole('button', { name: 'Draw polygon' })
    await expect(polygon).toBeEnabled()
    await polygon.focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Cancel drawing' }),
    ).toBeVisible()
  })
})
