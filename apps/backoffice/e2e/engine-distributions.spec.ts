import { expect, test, type Page } from '@playwright/test'
import { openAs, writer } from './support.ts'
import { openEngine, restoring } from './flows-support.ts'

// Against the live stack: the distributions tab. The specs that pause a flow of a distribution
// lift the pause and delete the binding the pause made.

const tab = '/catalog/pipelines/distributions'
const own = 'distribution.probe.museums.pois'

const rowOf = (page: Page, id: string) =>
  page.locator(`article[data-distribution="${id}"]`)

async function resolved(page: Page) {
  await expect(page.getByText(/Resolving \d+ of/)).toHaveCount(0)
  await expect(page.getByText('Resolving the pipelines')).toHaveCount(0)
}

test.describe('the distributions tab', () => {
  test('resolves every distribution with one request to the engine', async ({
    page,
  }) => {
    const asked: string[] = []
    page.on('request', (request) => {
      const { pathname } = new URL(request.url())
      if (pathname.startsWith('/orchestrator/distribution-flows'))
        asked.push(pathname)
    })
    await openAs(page, writer, `${tab}?q=museums`)
    await expect(
      page.locator('article[data-distribution]').first(),
    ).toBeVisible()
    await resolved(page)
    await expect(page.getByTestId('summary')).toContainText(
      'The engine resolved them in 1 request.',
    )
    expect(asked).toEqual(['/orchestrator/distribution-flows'])
    await expect(
      rowOf(page, 'museums.pois').locator('[data-flow]').first(),
    ).toBeVisible()
  })

  test('filters in the address and keeps the filters on reload', async ({
    page,
  }) => {
    await openAs(page, writer, tab)
    await resolved(page)
    const cards = page.locator('article[data-distribution]')
    await expect(cards.first()).toBeVisible()
    const all = await cards.count()
    expect(all).toBeGreaterThan(5)

    await page.getByLabel('Flow', { exact: true }).selectOption('content')
    await expect(page).toHaveURL(/flow=content/)
    await expect(
      page.getByRole('heading', { name: 'Next runs of content' }),
    ).toBeVisible()
    await expect(rowOf(page, 'museums.pois')).toBeVisible()
    await page.getByLabel('Flow', { exact: true }).selectOption('')

    await page.getByLabel('Search distributions').fill('museums')
    await expect(page).toHaveURL(/q=museums/)
    await expect(rowOf(page, 'museums.pois')).toBeVisible()
    await expect(cards).not.toHaveCount(all)
    await page
      .getByLabel('Standard')
      .selectOption({ label: 'OpenDataHub content' })
    await page.getByLabel('Nature').selectOption({ label: 'Static' })
    await expect(page).toHaveURL(/standard=opendatahub-content/)
    await page.reload()
    await expect(page.getByLabel('Search distributions')).toHaveValue('museums')
    await expect(rowOf(page, 'museums.pois')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page).toHaveURL(/\/pipelines\/distributions$/)
    await resolved(page)
    await expect(cards).toHaveCount(all)

    await page.getByRole('button', { name: 'No pipeline applies' }).click()
    await expect(page).toHaveURL(/none=1/)
    await resolved(page)
    for (const card of await cards.all())
      await expect(card).toContainText('No flow applies')
    await page.getByRole('button', { name: 'No pipeline applies' }).click()

    await page.getByLabel('Search distributions').fill('museums.pois')
    await page.getByLabel('Last run').selectOption('succeeded')
    await expect(page).toHaveURL(/status=succeeded/)
    await resolved(page)
    await expect(rowOf(page, 'museums.pois')).toBeVisible()
  })

  test('lists the next runs and sorts by the soonest', async ({ page }) => {
    await openAs(page, writer, tab)
    await expect(
      page.getByTestId('next-runs').getByRole('listitem').first(),
    ).toBeVisible()
    await page.getByLabel('Sort by').selectOption('next')
    await expect(page).toHaveURL(/sort=next/)
    await resolved(page)
    await expect(
      page.locator('article[data-distribution]').first(),
    ).toBeVisible()
  })

  test('pauses one flow of a distribution from its card and resumes it', async ({
    page,
  }) => {
    const engine = await openEngine(page, writer, `${tab}?q=museums.pois`)
    test.skip(
      (await engine.binding(own)) !== null,
      'museums.pois already has its own probe',
    )
    try {
      await restoring(engine, async () => {
        await resolved(page)
        const card = rowOf(page, 'museums.pois')
        const pause = card.getByRole('switch', {
          name: 'probe for museums.pois active',
        })
        await expect(pause).toBeChecked()
        await pause.click()
        const dialog = page.getByRole('dialog', {
          name: 'Pause probe for museums.pois?',
        })
        await dialog.getByLabel('Reason (optional)').fill('e2e: host migration')
        await dialog.getByRole('button', { name: 'Pause', exact: true }).click()
        await expect(pause).not.toBeChecked()
        const held = card.getByTestId('held-by')
        await expect(held).toContainText(
          'Held by the pause on museums.pois · own schedule',
        )

        await page.goto(`${tab}?paused=1`)
        await resolved(page)
        await expect(rowOf(page, 'museums.pois')).toBeVisible()
        await rowOf(page, 'museums.pois')
          .getByTestId('held-by')
          .getByRole('link')
          .click()
        await expect(page).toHaveURL(new RegExp(`/pipelines/bindings/${own}$`))
        await page.goBack()

        await rowOf(page, 'museums.pois')
          .getByRole('switch', { name: 'probe for museums.pois active' })
          .click()
        await page
          .getByRole('dialog', { name: 'Resume probe for museums.pois?' })
          .getByRole('button', { name: 'Resume', exact: true })
          .click()
        await expect(rowOf(page, 'museums.pois')).toHaveCount(0)
      })
    } finally {
      await engine.deleteBinding(own)
    }
  })

  test('changes the schedule of one distribution, then removes it again', async ({
    page,
  }) => {
    const engine = await openEngine(page, writer, `${tab}?q=museums.pois`)
    test.skip(
      (await engine.binding(own)) !== null,
      'museums.pois already has its own probe',
    )
    try {
      await resolved(page)
      const card = rowOf(page, 'museums.pois')
      await card
        .getByRole('button', {
          name: 'Change schedule… of probe for museums.pois',
        })
        .click()
      const dialog = page.getByRole('dialog', {
        name: 'Change the schedule of probe for one distribution',
      })
      await dialog.getByLabel('Every', { exact: true }).fill('30')
      await dialog.getByRole('button', { name: 'Save' }).click()
      await expect(card).toContainText(
        'Changed the schedule of probe for museums.pois.',
      )
      const made = await engine.binding(own)
      expect(made?.scope).toBe('distribution')
      expect(made?.schedule).toEqual({ everySeconds: 1800 })
      await expect(card.locator('[data-flow="probe"]')).toBeVisible()
      await expect(card).toContainText('museums.pois · own schedule')
    } finally {
      await engine.deleteBinding(own)
    }
  })

  test('starts a dry test run from a card and opens it on the canvas', async ({
    page,
  }) => {
    await openAs(page, writer, `${tab}?q=museums.pois`)
    await resolved(page)
    await rowOf(page, 'museums.pois')
      .getByRole('button', { name: 'Test run content for museums.pois' })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Dry run of content' })
    await expect(dialog).toContainText('museums.pois')
    await dialog.getByRole('button', { name: 'Start dry run' }).click()
    await expect(dialog.getByTestId('test-run-result')).toContainText(
      'Dry run started',
    )
    await dialog
      .getByRole('link', { name: 'Open the result on the flow canvas' })
      .click()
    await expect(page).toHaveURL(/\/pipelines\/flows\/content\/edit\?run=/)
  })

  test('starts a dry test run from the distribution page', async ({ page }) => {
    await openAs(page, writer, '/catalog/distributions/museums.pois')
    await page
      .locator('article[data-flow="content"]')
      .getByRole('button', { name: 'Test run (dry): content' })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Dry run of content' })
    await dialog.getByRole('button', { name: 'Start dry run' }).click()
    await expect(dialog.getByTestId('test-run-result')).toContainText(
      'Dry run started',
    )
    await expect(dialog.getByRole('link', { name: 'Details' })).toHaveAttribute(
      'href',
      /\/pipelines\/runs\//,
    )
  })

  test('shows an operator the schedule and pause levers, not the author ones', async ({
    page,
  }) => {
    await openAs(page, 'pipeline-operator', `${tab}?q=museums.pois`)
    await resolved(page)
    const card = rowOf(page, 'museums.pois')
    await expect(
      card.getByRole('button', {
        name: 'Change schedule… of probe for museums.pois',
      }),
    ).toBeVisible()
    await expect(card.getByRole('button', { name: /^Run probe/ })).toBeVisible()
    await expect(
      card.getByRole('button', { name: /^Change settings/ }),
    ).toHaveCount(0)
    await expect(card.getByRole('button', { name: /^Test run/ })).toHaveCount(0)
    await expect(
      card.getByRole('switch', { name: 'probe for museums.pois active' }),
    ).toBeEnabled()
  })

  test('shows a viewer the cards without the levers', async ({ page }) => {
    await openAs(page, 'pipeline-viewer', `${tab}?q=museums.pois`)
    await resolved(page)
    const card = rowOf(page, 'museums.pois')
    await expect(card).toBeVisible()
    await expect(
      card.getByRole('button', { name: /^(Run|Change|Test run)/ }),
    ).toHaveCount(0)
    await expect(
      card.getByRole('switch', { name: 'probe for museums.pois active' }),
    ).toBeDisabled()
  })
})
