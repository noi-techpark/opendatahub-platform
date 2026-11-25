import { expect, test, type Locator, type Page } from '@playwright/test'
import { stubBaseMap, stubTimeseriesApi } from './dashboard-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  signInAs,
  storedDashboard,
  withLanguages,
} from './support.ts'

// Every widget of the catalogue is added the way a person adds it, saved, and shown again after a
// reload: the same in each engine the project list names. One person, one dashboard, so the
// specs run one after the other (the config has one worker).
const persona = 'user'

interface Entry {
  /** The title the catalogue shows, and the frame when the widget has one. */
  title: string
  /** The widget's frame, a region named by `title`, unless it draws its content alone. */
  place?: (page: Page) => Locator
  /** The stored widget type. */
  type: string
  /** Whether the person is asked for options after adding. */
  configures: boolean
  /** What a working widget shows, from the page's point of view. */
  renders: (page: Page, frame: Locator) => Promise<void>
}

const main = (page: Page) => page.getByRole('main')

const entries: Entry[] = [
  {
    title: 'Section title',
    type: 'console.section-title',
    configures: true,
    place: (page) =>
      main(page).getByRole('heading', { level: 2, name: 'New section' }),
    renders: async (_page, heading) => {
      await expect(heading).toBeVisible()
    },
  },
  {
    title: 'Text',
    type: 'console.text',
    configures: true,
    place: (page) =>
      main(page).getByText('A short note for this part of the dashboard.'),
    renders: async (_page, text) => {
      await expect(text).toBeVisible()
    },
  },
  {
    title: 'Databrowser table link',
    type: 'console.databrowser-link',
    configures: true,
    place: (page) => main(page).getByRole('link', { name: /Parking stations/ }),
    renders: async (_page, link) => {
      await expect(link).toHaveAttribute(
        'href',
        /^https:\/\/databrowser\.opendatahub\.com\/dataset\/table\/mobility\/ParkingStation/,
      )
    },
  },
  {
    title: 'My tools',
    type: 'console.tools',
    configures: false,
    renders: async (_page, frame) => {
      await expect(
        frame.getByRole('link', { name: /^Open/ }).first(),
      ).toBeVisible()
    },
  },
  {
    title: 'Your access',
    type: 'console.access',
    configures: false,
    renders: async (_page, frame) => {
      await expect(
        frame.getByRole('link', { name: /View access/ }),
      ).toBeVisible()
    },
  },
  {
    title: 'Tokens',
    type: 'console.tokens',
    configures: false,
    renders: async (_page, frame) => {
      await expect(frame.getByRole('link').first()).toBeVisible()
    },
  },
  {
    title: 'Map with dataset rail',
    type: 'odh-map-view',
    configures: true,
    renders: async (page, frame) => {
      const map = frame.locator('odh-map-view')
      await expect(map.locator('.maplibregl-canvas')).toBeVisible()
      const canvas = await map.locator('.maplibregl-canvas').boundingBox()
      expect(canvas!.width).toBeGreaterThan(100)
      await expect(map.getByRole('checkbox').first()).toBeVisible()
      void page
    },
  },
  {
    title: 'Time series chart',
    type: 'odh-timeseries-chart',
    configures: true,
    renders: async (_page, frame) => {
      await expect(
        frame.locator('odh-timeseries-chart svg path').first(),
      ).toBeAttached()
    },
  },
]

/** A style the base map's host would answer: enough for the map to load and ask for the layers' tiles. */
async function stubStyle(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        version: 8,
        sources: {},
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#eef0f3' },
          },
        ],
      }),
    }),
  )
}

test.describe('every catalogue widget can be added and shows its content', () => {
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  for (const entry of entries) {
    test(`adds ${entry.title}, saves it and shows it after a reload`, async ({
      page,
    }) => {
      await stubTimeseriesApi(page)
      await stubBaseMap(page)
      if (entry.type === 'odh-map-view') await stubStyle(page)
      const tiles: number[] = []
      page.on('response', (response) => {
        if (/\/tiles\//.test(response.url())) tiles.push(response.status())
      })
      const bearer = captureBearer(page)
      await signInAs(page, persona)
      await expect(
        page.getByRole('heading', { level: 1, name: /Welcome back/ }),
      ).toBeVisible()
      await putDashboard(page, await bearer)
      await page.reload()
      await page.getByRole('button', { name: 'Add widget' }).click()

      const drawer = page.getByRole('dialog', { name: 'Add a widget' })
      await drawer
        .getByRole('button', { name: `Preview and add ${entry.title}` })
        .click()
      await expect(drawer.getByRole('group', { name: 'Preview' })).toBeVisible()
      await drawer.getByRole('button', { name: 'Add to dashboard' }).click()
      if (entry.configures) {
        const configure = page.getByRole('dialog', {
          name: `Configure ${entry.title}`,
        })
        await expect(configure).toBeVisible()
        await configure.getByRole('button', { name: 'Apply' }).click()
        await expect(configure).toBeHidden()
      }
      const toolbar = page.getByRole('toolbar')
      await toolbar.getByRole('button', { name: 'Save' }).click()
      await expect(page.getByText('Dashboard saved.')).toBeVisible()
      const stored = await storedDashboard(page, await bearer)
      expect(stored!.doc.widgets.map((w) => w.type)).toContain(entry.type)

      await page.reload()
      const frame =
        entry.place?.(page) ??
        main(page).getByRole('region', { name: entry.title, exact: true })
      await expect(frame).toBeVisible()
      await entry.renders(page, frame)
      if (entry.type === 'odh-map-view') {
        await frame
          .locator('odh-map-view')
          .getByRole('checkbox')
          .first()
          .check()
        await expect
          .poll(() => tiles, 'the layer tiles are asked for and served')
          .toContain(200)
      }
    })
  }
})
