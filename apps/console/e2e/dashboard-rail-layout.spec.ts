import { expect, test } from '@playwright/test'
import {
  addRail,
  laidOut,
  inFreeView,
  overlap,
  placeWidget,
  scrollers,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  withLanguages,
} from './support.ts'

// Where the add rail goes and what it leaves of the page, at the widths of a phone, a laptop and a
// desktop, on a dashboard long enough to scroll. The rail stands beside the dashboard only where the
// grid keeps the wide layout next to it; on other screens it is a side sheet over the dashboard's
// right edge, and on a phone a bottom sheet.
const persona = 'user'

test.describe.configure({ mode: 'default' })

test.describe('the add rail at every width', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  const widths: [number, number, string][] = [
    [375, 812, 'sheet'],
    [1024, 768, 'over'],
    [1100, 800, 'over'],
    [1280, 800, 'over'],
    [1920, 1000, 'beside'],
  ]

  for (const [width, height, expected] of widths) {
    test(`at ${width} px the new widget is in view, clear of the rail, and only the rail scrolls`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await stubTimeseriesApi(page)
      await stubBaseMap(page)
      const bearer = captureBearer(page)
      await signInAs(page, persona)
      await expect(
        page.getByRole('heading', { level: 1, name: /Welcome back/ }),
      ).toBeVisible()
      await putDashboard(page, await bearer, laidOut)
      await page.reload()
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      const grid = page.locator('[data-breakpoint]')
      await expect(grid).toBeVisible()
      const layout = await grid.getAttribute('data-breakpoint')
      // A phone edits a list in place of the grid, so only a grid has widgets to keep.
      const first = page.locator('[data-widget-id="h1"]')
      const marked = (await first.count()) > 0
      if (marked) {
        await first.evaluate((element) => {
          ;(window as unknown as { marked: Element }).marked = element
        })
      }

      const rail = await placeWidget(page, 'Link')
      const side = await rail.getAttribute('data-side')
      expect(side).toBe(expected)
      const draft = page.locator('[data-widget-id]').last()
      await expect
        .poll(
          () => inFreeView(page, draft, rail),
          `the new widget is in view, clear of the ${side} rail and the toolbar`,
        )
        .toBe(true)
      if (side === 'beside') {
        expect(await overlap(grid, rail), 'the grid narrows for the rail').toBe(
          false,
        )
        expect(
          (await grid.evaluate((element) => element.clientWidth)) >= 900,
          'the grid keeps the wide layout next to the rail',
        ).toBe(true)
      }
      // The toolbar is edge to edge of the grid's area, opaque, and never over a rail beside it.
      const bar = (await page.getByRole('toolbar').boundingBox())!
      const area = (await grid.boundingBox())!
      expect(bar.x).toBeLessThanOrEqual(area.x + 1)
      expect(bar.x + bar.width).toBeGreaterThanOrEqual(area.x + area.width - 1)
      if (side === 'beside') {
        expect(await overlap(page.getByRole('toolbar'), rail)).toBe(false)
      }
      await shot(page, `rail-draft-${width}`, false)
      expect(
        (await scrollers(page)).filter(
          (name) => !name.includes('add-widget-rail'),
        ),
        'only the rail scrolls',
      ).toEqual([])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        'no sideways scroll',
      ).toBe(true)

      await rail.getByRole('button', { name: 'Cancel' }).click()
      await expect(addRail(page)).toHaveCount(0)
      await expect(grid).toHaveAttribute('data-breakpoint', layout!)
      if (marked) {
        expect(
          await first.evaluate(
            (element) =>
              (window as unknown as { marked: Element }).marked === element,
          ),
          'the widgets were not remounted',
        ).toBe(true)
      }
      test
        .info()
        .annotations.push({ type: 'side', description: `${width}: ${side}` })
    })
  }
})
