import { expect, test, type Page } from '@playwright/test'

// Around the default map centre, which is South Tyrol; away from the map's zoom control.
const centre = [
  [0.45, 0.4],
  [0.55, 0.4],
  [0.55, 0.6],
  [0.45, 0.6],
  [0.45, 0.4],
] as const

const southWest = [
  [0.1, 0.7],
  [0.25, 0.7],
  [0.25, 0.9],
  [0.1, 0.9],
  [0.1, 0.7],
] as const

type Corners = readonly (readonly [number, number])[]
type Pointer = (x: number, y: number) => Promise<void>

// Two taps in quick succession are a double click, which ends the shape.
const apart = 250

async function openArea(page: Page) {
  await page.goto('/datasets')
  const tile = page.waitForResponse(
    (response) =>
      response.url().includes('tiles.openfreemap.org/planet') && response.ok(),
    { timeout: 60_000 },
  )
  await page.getByRole('button', { name: 'Filter by area' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.maplibregl-canvas')).toBeVisible()
  await tile
  return dialog
}

// The map takes a moment to load its style, and drawing before that adds nothing; a try that left
// no area is cancelled and made again.
async function drawPolygon(
  page: Page,
  corners: Corners,
  point: Pointer = (x, y) => page.mouse.click(x, y, { delay: 20 }),
) {
  const dialog = page.getByRole('dialog')
  const canvas = dialog.locator('.maplibregl-canvas')
  await expect(async () => {
    const cancel = dialog.getByRole('button', {
      name: 'Cancel drawing',
      exact: true,
    })
    if (await cancel.isVisible()) await cancel.click()
    await dialog
      .getByRole('button', { name: 'Draw polygon', exact: true })
      .click()
    const box = (await canvas.boundingBox())!
    for (const [x, y] of corners) {
      await point(box.x + box.width * x, box.y + box.height * y)
      await page.waitForTimeout(apart)
    }
    await expect(
      dialog.getByRole('button', { name: 'Clear area', exact: true }).first(),
    ).toBeEnabled({ timeout: 2_000 })
  }).toPass({ timeout: 30_000 })
}

async function applyArea(page: Page) {
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Show datasets in this area', exact: true })
    .click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/shape=/)
}

test.describe('drawing the area on the map', () => {
  test.setTimeout(90_000)

  test('simplifies a typed area with too many corners and says so', async ({
    page,
  }) => {
    await openArea(page)
    const corners = Array.from({ length: 400 }, (_, index) => {
      const angle = (index / 400) * 2 * Math.PI
      return `${(11.4 + 0.2 * Math.cos(angle)).toFixed(6)} ${(46.5 + 0.1 * Math.sin(angle)).toFixed(6)}`
    })
    const wkt = `POLYGON ((${[...corners, corners[0]].join(', ')}))`
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Polygon as WKT').fill(wkt)
    await dialog
      .getByRole('button', { name: 'Set area from WKT', exact: true })
      .click()
    await expect(dialog).toContainText(/simplified from 400 to \d+ points/)
    await applyArea(page)
    expect(
      decodeURIComponent(new URL(page.url()).searchParams.get('shape')!).length,
    ).toBeLessThanOrEqual(5000)
  })

  test('draws a polygon with the mouse and filters by it', async ({ page }) => {
    await openArea(page)
    await drawPolygon(page, centre, async (x, y) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.up()
    })
    await applyArea(page)
    await expect(
      page.getByRole('group', { name: 'Active filters' }),
    ).toContainText('Area')
    await expect(
      page
        .getByRole('list', { name: /datasets/i })
        .or(page.locator('article'))
        .first(),
    ).toBeVisible()
    await expect(page).not.toHaveURL(/\/(datasets|distributions)\/[^?]/)
  })

  test('redraws the polygon, then clears the area', async ({ page }) => {
    await openArea(page)
    await drawPolygon(page, centre)
    await applyArea(page)
    const first = page.url()

    await page.getByRole('button', { name: 'Change area' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Clear area', exact: true })
      .last()
      .click()
    await drawPolygon(page, southWest)
    await applyArea(page)
    expect(page.url()).not.toBe(first)

    await page.getByRole('button', { name: /Remove filter: Area/ }).click()
    await expect(page).not.toHaveURL(/shape=/)
  })

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true })

    test('draws a polygon by tapping the corners', async ({ page }) => {
      await openArea(page)
      await drawPolygon(page, centre, (x, y) => page.touchscreen.tap(x, y))
      await applyArea(page)
      await expect(
        page.getByRole('group', { name: 'Active filters' }),
      ).toContainText('Area')
    })
  })
})
