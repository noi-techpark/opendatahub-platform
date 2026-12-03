import { expect, test } from '@playwright/test'
import { scan } from './axe.ts'
import { pick } from './select.ts'
import { withWildcardField } from './wildcard-schema.ts'

const dottedId = 'parking-stations.bolzano.static'

test.describe('accessibility of the public catalog', () => {
  test('the search', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search')
  })

  test('the search with a filter, an active chip and the German texts', async ({
    page,
  }) => {
    await page.goto('/?category=mobility&sort=title')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search-filtered')

    await pick(page.getByLabel('Language'), 'de')
    await expect(page.getByRole('heading', { name: 'Kategorie' })).toBeVisible()
    await scan(page, 'search-de')
  })

  test('the area dialog, with its coordinates form', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Filter by area' }).click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByRole('button', { name: 'Draw polygon' }),
    ).toBeEnabled()
    await expect(dialog.getByLabel('West')).toBeVisible()
    await scan(page, 'area-dialog')

    await dialog.getByLabel('Polygon as WKT').fill('POLYGON ((1 2, 3 4))')
    await dialog
      .getByRole('button', { name: 'Set area from WKT', exact: true })
      .click()
    // The map of the dialog has an alert of its own where the base map cannot be reached.
    await expect(
      dialog
        .getByRole('group', { name: 'Enter coordinates' })
        .getByRole('alert'),
    ).toBeVisible()
    await scan(page, 'area-wkt-error')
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

  test('the coverage panel with its coordinates, and the schema with its help open', async ({
    page,
  }) => {
    await page.goto('/datasets/bike-sharing')
    await page.getByRole('button', { name: 'Show coordinates' }).click()
    await expect(page.getByText(/^West 6\.0328/)).toBeVisible()
    await scan(page, 'dataset-coordinates')

    await withWildcardField(page, dottedId)
    await page.goto(`/distributions/${dottedId}/schema`)
    await page.getByRole('button', { name: 'About the field notation' }).click()
    await expect(page.getByText(/A field with \* is a wildcard/)).toBeVisible()
    await scan(page, 'schema-help')
  })

  test('the maps of a dataset and of a distribution', async ({ page }) => {
    await page.goto('/datasets/parking-stations/map')
    await expect(page.getByRole('group', { name: 'Layers' })).toBeVisible()
    await expect(
      page.getByRole('region', {
        name: 'Map of the distributions of this dataset',
      }),
    ).toBeVisible()
    await scan(page, 'dataset-map')

    await page.goto('/distributions/bike-sharing.merano/map')
    await expect(
      page.getByRole('region', { name: 'Map of this distribution' }),
    ).toBeVisible()
    await scan(page, 'distribution-map')
  })

  test('the maps on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/datasets/parking-stations/map')
    await expect(
      page.getByRole('region', {
        name: 'Map of the distributions of this dataset',
      }),
    ).toBeVisible()
    await scan(page, 'dataset-map-narrow')
    await page.getByRole('button', { name: 'Layers' }).click()
    await expect(
      page.getByRole('dialog').getByRole('group', { name: 'Layers' }),
    ).toBeVisible()
    await scan(page, 'dataset-map-layers-sheet')
    await page.keyboard.press('Escape')
    await page.goto('/distributions/bike-sharing.merano')
    await expect(
      page.getByRole('heading', { name: 'Geographic coverage' }),
    ).toBeVisible()
    await scan(page, 'distribution-narrow')
  })

  test('the not-found page', async ({ page }) => {
    await page.goto('/no/such/page')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await scan(page, 'not-found')
  })

  test('the narrow screen with the menu open', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/')
    await expect(page.getByText(/\d+ datasets?/).first()).toBeVisible()
    await scan(page, 'search-narrow')
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'menu-narrow')
  })

  test('keyboard users reach the content and the area controls', async ({
    page,
  }) => {
    await page.goto('/')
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
