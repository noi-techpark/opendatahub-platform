import { expect, test, type Page } from '@playwright/test'
import { scan } from './axe.ts'
import { expectPicked, pick } from './select.ts'
import { failedRun } from './runs-support.ts'
import { openAs, writer } from './support.ts'

const query = (page: Page) =>
  Object.fromEntries(new URL(page.url()).searchParams)

const above = (page: Page, list: string) =>
  page.getByRole('navigation', {
    name: `Pagination of ${list}, above the list`,
  })
const below = (page: Page, list: string) =>
  page.getByRole('navigation', {
    name: `Pagination of ${list}, below the list`,
  })

test.describe('paging the lists of the catalog module', () => {
  test('pages the collections, with a pager above and below, in the address', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/collections?pagesize=20')
    await expect(above(page, 'Collections')).toContainText(/^1–20 of \d+$/)
    await expect(below(page, 'Collections')).toContainText(/^1–20 of \d+$/)
    await expect(
      below(page, 'Collections').getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()
    await expect(page.getByRole('button', { name: /show more/i })).toHaveCount(
      0,
    )
    const first = (await page.locator('tbody tr').first().textContent())!

    await below(page, 'Collections')
      .getByRole('button', { name: 'Next page' })
      .click()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
    await expect(above(page, 'Collections')).toContainText(/^21–\d+ of \d+$/)
    await expect(
      above(page, 'Collections').getByRole('button', { name: 'Page 2' }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('tbody tr').first()).not.toHaveText(first)

    await page.goBack()
    await expect(page).toHaveURL(/\/catalog\/collections\?pagesize=20$/)
    await expect(page.locator('tbody tr').first()).toHaveText(first)
    await page.goForward()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
  })

  test('starts again at the first page when the page size changes', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/collections?pagesize=20&page=2')
    await expect(above(page, 'Collections')).toContainText(/^21–/)
    const size = page.getByRole('combobox', { name: 'Rows per page' }).first()
    await pick(size, '100')
    await expect(page).toHaveURL(/\/catalog\/collections\?pagesize=100$/)
    await expect(above(page, 'Collections')).toContainText(/^1–\d+ of \d+$/)
    await expectPicked(size, '100')
  })

  test('shows the last page for a page past it and leaves the address', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/collections?pagesize=20&page=99')
    await expect(above(page, 'Collections')).toContainText(/^21–\d+ of \d+/)
    expect(query(page)).toEqual({ pagesize: '20', page: '99' })
  })

  test('turns the page with the keyboard and announces the range', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20')
    const next = above(page, 'Datasets').getByRole('button', {
      name: 'Next page',
    })
    await next.focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '2' })
    await expect(next).toBeFocused()
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing' }),
    ).toHaveText(/^Showing 21–40 of \d+$/)
    await scan(page, 'datasets-paged')
  })

  test('brings the top of the list into view after a change from the pager below', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/collections?pagesize=20')
    const next = below(page, 'Collections').getByRole('button', {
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
    await expect(above(page, 'Collections')).toContainText(/^21–/)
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

  test('pages the datasets and goes back to page one on a filter', async ({
    page,
  }) => {
    await openAs(page, 'editor', '/catalog/datasets?pagesize=20')
    await expect(above(page, 'Datasets')).toContainText(/^1–20 of \d+$/)
    await below(page, 'Datasets')
      .getByRole('button', { name: 'Page 3' })
      .click()
    await expect.poll(() => query(page)).toEqual({ pagesize: '20', page: '3' })
    await expect(above(page, 'Datasets')).toContainText(/^41–\d+ of \d+$/)

    await page.getByLabel('Collection').fill('parking-stations')
    await page.getByRole('button', { name: 'Filter' }).click()
    await expect
      .poll(() => query(page))
      .toEqual({ collection: 'parking-stations', pagesize: '20' })
  })
})

test.describe('paging the runs', () => {
  async function engineRuns(page: Page, total: number) {
    const runs = Array.from({ length: total }, (_, index) => ({
      ...failedRun,
      id: `0193a4d0-0000-7000-8000-${String(index).padStart(12, '0')}`,
      datasetId: `bulk.run-${String(index).padStart(2, '0')}`,
    }))
    await page.route(/\/orchestrator\/flow-runs\?/, async (route) => {
      const params = new URL(route.request().url()).searchParams
      const pagenumber = Number(params.get('pagenumber'))
      const pagesize = Number(params.get('pagesize'))
      const refused =
        params.has('limit') ||
        params.has('cursor') ||
        !(pagenumber >= 1 && pagesize >= 1)
      const origin = route.request().headers()['origin'] ?? '*'
      await route.fulfill({
        status: refused ? 400 : 200,
        headers: {
          'content-type': refused
            ? 'application/problem+json'
            : 'application/json',
          'access-control-allow-origin': origin,
          vary: 'Origin',
        },
        body: JSON.stringify(
          refused
            ? {
                title: 'Bad Request',
                status: 400,
                detail: 'page with pagenumber and pagesize',
              }
            : {
                items: runs.slice(
                  (pagenumber - 1) * pagesize,
                  pagenumber * pagesize,
                ),
                total,
                totalPages: Math.ceil(total / pagesize),
                pagenumber,
                pagesize,
              },
        ),
      })
    })
  }

  test('pages the runs forward and back, with the page in the address', async ({
    page,
  }) => {
    await engineRuns(page, 45)
    await openAs(page, writer, '/catalog/pipelines/runs?status=&dismissed=all')
    await expect(page.locator('tbody tr')).toHaveCount(20)
    await expect(above(page, 'Runs')).toContainText('1–20 of 45')
    await expect(below(page, 'Runs')).toContainText('1–20 of 45')
    await expect(
      above(page, 'Runs').getByRole('button', { name: 'Previous page' }),
    ).toBeDisabled()

    await below(page, 'Runs').getByRole('button', { name: 'Next page' }).click()
    await expect
      .poll(() => query(page))
      .toEqual({ status: '', dismissed: 'all', page: '2' })
    await expect(page.locator('tbody tr')).toHaveCount(20)
    await below(page, 'Runs').getByRole('button', { name: 'Next page' }).click()
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await expect(above(page, 'Runs')).toContainText('41–45 of 45')
    await expect(
      below(page, 'Runs').getByRole('button', { name: 'Next page' }),
    ).toBeDisabled()

    await page.goBack()
    await expect(page).toHaveURL(/page=2$/)
    await expect(page.locator('tbody tr')).toHaveCount(20)
  })

  test('opens the page a link names and starts again at the first on a page size', async ({
    page,
  }) => {
    await engineRuns(page, 45)
    await openAs(
      page,
      writer,
      '/catalog/pipelines/runs?status=&dismissed=all&page=3',
    )
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await expect(above(page, 'Runs')).toContainText('41–45 of 45')
    const size = page.getByRole('combobox', { name: 'Rows per page' }).first()
    await pick(size, '50')
    await expect(page).toHaveURL(/status=&dismissed=all&pagesize=50$/)
    await expect(page.locator('tbody tr')).toHaveCount(45)
    await expect(above(page, 'Runs')).toContainText('1–45 of 45')
  })

  test('shows the last page for a link past it and leaves the address', async ({
    page,
  }) => {
    await engineRuns(page, 45)
    await openAs(
      page,
      writer,
      '/catalog/pipelines/runs?status=&dismissed=all&page=99',
    )
    await expect(page.locator('tbody tr')).toHaveCount(5)
    await expect(above(page, 'Runs')).toContainText('41–45 of 45')
    expect(query(page).page).toBe('99')
  })
})
