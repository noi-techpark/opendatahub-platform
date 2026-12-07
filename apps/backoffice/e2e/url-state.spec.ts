import { expect, test, type Page } from '@playwright/test'
import { expectPicked } from './select.ts'
import { firstCollection, openAs, writer, type Persona } from './support.ts'

// One round trip per view, as ADR 0002 asks: a link opens the view it names, a change writes the
// address, Back and Forward walk it, and a reload lands on the same view. Back and Forward come
// before the reload, because the sign-in round trip of a reload adds an entry of its own.

interface Trip {
  persona: Persona
  link: string
  /** The address of the link once the view has opened on it. */
  opened: RegExp
  /** What the link says, which the view must show. */
  shows(page: Page): Promise<void>
  change(page: Page): Promise<void>
  changed: RegExp
  /** What the change leaves on the view. */
  showsChange(page: Page): Promise<void>
}

async function roundTrip(page: Page, trip: Trip) {
  await openAs(page, trip.persona, trip.link)
  await expect(page).toHaveURL(trip.opened)
  await trip.shows(page)

  await trip.change(page)
  await expect(page).toHaveURL(trip.changed)
  await trip.showsChange(page)

  await page.goBack()
  await expect(page).toHaveURL(trip.opened)
  await trip.shows(page)

  await page.goForward()
  await expect(page).toHaveURL(trip.changed)
  await trip.showsChange(page)

  await page.reload()
  await expect(page).toHaveURL(trip.changed)
  await trip.showsChange(page)
}

const pressed = (page: Page, name: RegExp, on = true) =>
  expect(page.getByRole('button', { name, pressed: on })).toBeVisible()

test.describe('the view in the address, view by view', () => {
  test('flows list', async ({ page }) => {
    await roundTrip(page, {
      persona: 'pipeline-viewer',
      link: '/catalog/pipelines/flows?q=gtfs',
      opened: /\/flows\?q=gtfs$/,
      shows: async (p) => {
        await expect(p.getByLabel('Search flows')).toHaveValue('gtfs')
        await pressed(p, /Inactive only/, false)
      },
      change: (p) => p.getByRole('button', { name: /Inactive only/ }).click(),
      changed: /\/flows\?q=gtfs&inactive=1$/,
      showsChange: async (p) => {
        await expect(p.getByLabel('Search flows')).toHaveValue('gtfs')
        await pressed(p, /Inactive only/)
      },
    })
  })

  test('datasets list', async ({ page }) => {
    await roundTrip(page, {
      persona: 'pipeline-viewer',
      link: '/catalog/pipelines/datasets?standard=gtfs&sort=next',
      opened: /\/datasets\?standard=gtfs&sort=next$/,
      shows: async (p) => {
        await expectPicked(p.getByLabel('Standard', { exact: true }), 'gtfs')
        await expectPicked(p.getByLabel('Sort by'), 'next')
        await pressed(p, /No pipeline applies/, false)
      },
      change: (p) =>
        p.getByRole('button', { name: /No pipeline applies/ }).click(),
      changed: /\/datasets\?standard=gtfs&none=1&sort=next$/,
      showsChange: async (p) => {
        await expectPicked(p.getByLabel('Standard', { exact: true }), 'gtfs')
        await pressed(p, /No pipeline applies/)
      },
    })
  })

  test('bindings list', async ({ page }) => {
    await roundTrip(page, {
      persona: 'pipeline-viewer',
      link: '/catalog/pipelines/bindings?flow=content&scope=rule',
      opened: /\/bindings\?flow=content&scope=rule$/,
      shows: async (p) => {
        await expectPicked(p.getByLabel('Applies to'), 'rule')
        await expect(
          p.getByRole('checkbox', { name: 'content', exact: true }),
        ).toBeChecked()
        await pressed(p, /Paused only/, false)
      },
      change: (p) => p.getByRole('button', { name: /Paused only/ }).click(),
      changed: /\/bindings\?flow=content&scope=rule&paused=1$/,
      showsChange: (p) => pressed(p, /Paused only/),
    })
  })

  test('flow editor', async ({ page }) => {
    await roundTrip(page, {
      persona: writer,
      link: '/catalog/pipelines/flows/content/edit?sel=step:fetch&panel=node',
      opened: /\/edit\?sel=step:fetch&panel=node$/,
      shows: async (p) => {
        await expect(p.getByTestId('node-details')).toBeVisible()
      },
      change: (p) => p.getByTestId('ndv-close').click(),
      changed: /\/edit\?sel=step:fetch$/,
      showsChange: async (p) => {
        await expect(p.locator('.vue-flow__node').first()).toBeVisible()
        await expect(p.getByTestId('node-details')).toHaveCount(0)
      },
    })
  })

  test('script editor', async ({ page }) => {
    await roundTrip(page, {
      persona: writer,
      link: '/catalog/pipelines/scripts/content.geometry/edit?view=revisions',
      opened: /\/edit\?view=revisions$/,
      shows: (p) =>
        expect(p.getByRole('tab', { name: 'Revisions' })).toHaveAttribute(
          'aria-selected',
          'true',
        ),
      change: (p) => p.getByRole('tab', { name: 'Source' }).click(),
      changed: /\/content\.geometry\/edit$/,
      showsChange: (p) =>
        expect(p.getByRole('tab', { name: 'Source' })).toHaveAttribute(
          'aria-selected',
          'true',
        ),
    })
  })

  test('revisions of a flow', async ({ page }) => {
    await roundTrip(page, {
      persona: 'pipeline-viewer',
      link: '/catalog/pipelines/flows/content?sel=revision:1&panel=source',
      opened: /\/flows\/content\?sel=revision:1&panel=source$/,
      shows: (p) =>
        expect(
          p.getByRole('heading', { name: 'Source of revision 1' }),
        ).toBeVisible(),
      change: (p) =>
        p.getByRole('button', { name: 'Show the diff of revision 1' }).click(),
      changed: /\/flows\/content\?sel=revision:1$/,
      showsChange: (p) =>
        expect(
          p.getByRole('heading', { name: 'Diff of revision 1' }),
        ).toBeVisible(),
    })
  })

  test('catalog collections', async ({ page }) => {
    await roundTrip(page, {
      persona: 'editor',
      link: '/catalog/collections?q=park',
      opened: /\/catalog\/collections\?q=park$/,
      shows: (p) =>
        expect(p.getByLabel('Search collections')).toHaveValue('park'),
      change: async (p) => {
        await p.getByLabel('Search collections').fill('bike')
        await p.getByLabel('Search collections').press('Enter')
      },
      changed: /\/catalog\/collections\?q=bike$/,
      showsChange: (p) =>
        expect(p.getByLabel('Search collections')).toHaveValue('bike'),
    })
  })

  test('catalog datasets', async ({ page }) => {
    const collection = await firstCollection()
    await roundTrip(page, {
      persona: 'editor',
      link: `/catalog/datasets?collection=${collection.id}`,
      opened: new RegExp(`/catalog/datasets\\?collection=${collection.id}$`),
      shows: (p) =>
        expect(p.getByLabel('Collection id')).toHaveValue(collection.id),
      change: async (p) => {
        await p.getByLabel('Collection id').fill('')
        await p.getByRole('button', { name: 'Filter', exact: true }).click()
      },
      changed: /\/catalog\/datasets$/,
      showsChange: (p) => expect(p.getByLabel('Collection id')).toHaveValue(''),
    })
  })
})
