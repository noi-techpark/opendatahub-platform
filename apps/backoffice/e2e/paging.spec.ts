import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'
import { expectPicked, pick } from './select.ts'
import { failedRun } from './runs-support.ts'
import { openAs, writer } from './support.ts'

const query = (page: Page) =>
  Object.fromEntries(new URL(page.url()).searchParams)

const cursorOf = (offset: number) => encodeURIComponent(btoa(String(offset)))

const above = (page: Page, list: string) =>
  page.getByRole('navigation', {
    name: `Pagination of ${list}, above the list`,
  })
const below = (page: Page, list: string) =>
  page.getByRole('navigation', {
    name: `Pagination of ${list}, below the list`,
  })

test.describe('paging the lists of the catalog module', () => {
  test('pages the datasets, with a pager above and below, in the address', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20')
    await expect(above(page, 'Datasets')).toContainText(/^1–20 of \d+$/)
    await expect(below(page, 'Datasets')).toContainText(/^1–20 of \d+$/)
    await expect(
      below(page, 'Datasets').getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()
    await expect(page.getByRole('button', { name: /show more/i })).toHaveCount(
      0,
    )
    const first = (await page.locator('tbody tr').first().textContent())!

    await below(page, 'Datasets')
      .getByRole('button', { name: 'Next page' })
      .click()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
    await expect(above(page, 'Datasets')).toContainText(/^21–\d+ of \d+$/)
    await expect(
      above(page, 'Datasets').getByRole('button', { name: 'Page 2' }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('tbody tr').first()).not.toHaveText(first)

    await page.goBack()
    await expect(page).toHaveURL(/\/catalog\/datasets\?pagesize=20$/)
    await expect(page.locator('tbody tr').first()).toHaveText(first)
    await page.goForward()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
  })

  test('starts again at the first page when the page size changes', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20&page=2')
    await expect(above(page, 'Datasets')).toContainText(/^21–/)
    const size = page.getByRole('combobox', { name: 'Rows per page' }).first()
    await pick(size, '100')
    await expect(page).toHaveURL(/\/catalog\/datasets\?pagesize=100$/)
    await expect(above(page, 'Datasets')).toContainText(/^1–\d+ of \d+$/)
    await expectPicked(size, '100')
  })

  test('takes a page past the last one to the last page', async ({ page }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20&page=99')
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
  })

  test('turns the page with the keyboard and announces the range', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/distributions?pagesize=20')
    const next = above(page, 'Distributions').getByRole('button', {
      name: 'Next page',
    })
    await next.focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
    await expect(next).toBeFocused()
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing' }),
    ).toHaveText(/^Showing 21–40 of \d+$/)
    await scan(page, 'distributions-paged')
  })

  test('brings the top of the list into view after a change from the pager below', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20')
    const next = below(page, 'Datasets').getByRole('button', {
      name: 'Next page',
    })
    await next.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        page
          .locator('table')
          .first()
          .boundingBox()
          .then((b) => b!.y),
      )
      .toBeLessThan(0)
    await next.click()
    await expect(above(page, 'Datasets')).toContainText(/^21–/)
    await expect
      .poll(() =>
        page
          .locator('table')
          .first()
          .boundingBox()
          .then((b) => b!.y),
      )
      .toBeGreaterThanOrEqual(-1)
  })

  test('pages the distributions and goes back to page one on a filter', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/distributions?pagesize=20')
    await expect(above(page, 'Distributions')).toContainText(/^1–20 of \d+$/)
    await below(page, 'Distributions')
      .getByRole('button', { name: 'Page 3' })
      .click()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '3' })
    await expect(above(page, 'Distributions')).toContainText(/^41–\d+ of \d+$/)

    await page.getByLabel('Dataset').fill('parking-stations')
    await page.getByRole('button', { name: 'Filter' }).click()
    await expect
      .poll(() => query(page))
      .toEqual({ dataset: 'parking-stations', pagesize: '20' })
  })
})

test.describe('paging the runs, which the engine pages by cursor', () => {
  async function engineRuns(page: Page, total: number) {
    const runs = Array.from({ length: total }, (_, index) => ({
      ...failedRun,
      id: `0193a4d0-0000-7000-8000-${String(index).padStart(12, '0')}`,
      distributionId: `bulk.run-${String(index).padStart(2, '0')}`,
    }))
    await page.route(/\/orchestrator\/flow-runs\?/, async (route) => {
      const params = new URL(route.request().url()).searchParams
      const from = params.get('cursor')
        ? Number(atob(params.get('cursor')!))
        : 0
      const limit = Number(params.get('limit'))
      const origin = route.request().headers()['origin'] ?? '*'
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': origin,
          vary: 'Origin',
        },
        body: JSON.stringify({
          items: runs.slice(from, from + limit),
          ...(from + limit < total
            ? { nextCursor: btoa(String(from + limit)) }
            : {}),
        }),
      })
    })
  }

  test('walks the pages forward and back, with page and cursor in the address', async ({
    page,
  }) => {
    await engineRuns(page, 45)
    await openAs(page, writer, '/catalog/pipelines/runs?status=&dismissed=all')
    await expect(page.locator('tbody tr')).toHaveCount(20)
    await expect(above(page, 'Runs')).toContainText('Page 1')
    await expect(
      above(page, 'Runs').getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()

    await below(page, 'Runs').getByRole('button', { name: 'Next page' }).click()
    await expect(page).toHaveURL(
      new RegExp(`status=&dismissed=all&page=2&cursor=${cursorOf(20)}$`),
    )
    await expect(page.locator('tbody tr')).toHaveCount(20)
    await below(page, 'Runs').getByRole('button', { name: 'Next page' }).click()
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await expect(above(page, 'Runs')).toContainText('Page 3')
    await expect(
      below(page, 'Runs').getByRole('button', { name: 'Next page' }),
    ).toBeDisabled()

    await above(page, 'Runs')
      .getByRole('button', { name: 'Previous page' })
      .click()
    await expect(page).toHaveURL(new RegExp(`page=2&cursor=${cursorOf(20)}$`))
    await page.goBack()
    await expect(page).toHaveURL(new RegExp(`page=3&cursor=${cursorOf(40)}$`))
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await page.goForward()
    await expect(page.locator('tbody tr')).toHaveCount(20)
  })

  test('opens the page a link names and finds the pages before it', async ({
    page,
  }) => {
    await engineRuns(page, 45)
    await openAs(
      page,
      writer,
      `/catalog/pipelines/runs?status=&dismissed=all&page=3&cursor=${cursorOf(40)}`,
    )
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await expect(above(page, 'Runs')).toContainText('Page 3')
    await above(page, 'Runs').getByRole('button', { name: 'Page 2' }).click()
    await expect(page).toHaveURL(new RegExp(`page=2&cursor=${cursorOf(20)}$`))
    await expect(page.locator('tbody tr')).toHaveCount(20)
  })
})
