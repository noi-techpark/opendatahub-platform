import { expect, test } from '@playwright/test'
import { stubWorld } from './support.ts'

const live = 'sta-public-transport.gtfs-rt-vehicle-positions-json'

test.describe('the odh-map-view element on its demo page', () => {
  test('lists the collections, draws the ones named by the page and reads the live feed beside them', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(
      map.getByRole('checkbox', { name: /Public transport/ }).first(),
    ).toBeChecked()
    await expect(
      map.getByRole('checkbox', { name: /Parking stations/ }),
    ).not.toBeChecked()
    await expect(
      map
        .getByText('2 of 2 shown on the map')
        .or(map.getByText('1 of 2 shown on the map')),
    ).toBeVisible()
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    expect(seen.feeds).toEqual(['https://gtfs.example/vehicle-positions'])
    await expect.poll(() => seen.tiles.length).toBeGreaterThan(0)
    expect(
      seen.tiles.every((url) =>
        url.includes('keys=sta-public-transport.gtfs-static'),
      ),
    ).toBe(true)
  })

  test('lists every dataset of a collection under it, with a switch for the live feeds a browser can read only', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    const feeds = page
      .locator('#local')
      .getByRole('list', { name: 'Datasets of Public transport' })
    await expect(feeds.getByRole('checkbox')).toHaveCount(1)
    await expect(
      feeds.getByRole('checkbox', { name: /vehicle positions/i }),
    ).toBeChecked()
  })

  test('shows the details of a vehicle with the tool actions of the catalog and tells the page', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(map.getByText(/3 vehicles/)).toBeVisible()
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '213' })
      .click()
    const details = map.getByRole('dialog')
    await expect(details.getByRole('heading', { name: '213' })).toBeVisible()
    await expect(
      details.getByText(
        'Belongs to Public transport, GTFS-RT vehicle positions',
      ),
    ).toBeVisible()
    const tool = details.getByRole('link', { name: 'Open in Databrowser' })
    await expect(tool).toHaveAttribute(
      'href',
      `https://databrowser.example/d/${live}/records/490`,
    )
    await expect(tool).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(
      details.getByRole('link', {
        name: 'Open this dataset in the catalog',
      }),
    ).toHaveAttribute(
      'href',
      `http://discovery.localhost:8800/datasets/${live}`,
    )
  })

  test('hands the destination to the page when it takes the event', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document
        .getElementById('local')!
        .addEventListener('odh-widget-navigate', (event) => {
          event.preventDefault()
          document.getElementById('log')!.textContent =
            `navigate ${(event as CustomEvent).detail.url}`
        }),
    )
    const map = page.locator('#local')
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('421')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '421' })
      .click()
    await map.getByRole('link', { name: 'Open in Databrowser' }).click()
    await expect(page.locator('#log')).toHaveText(
      `navigate https://databrowser.example/d/${live}/records/5310`,
    )
  })

  test('keeps the last positions and says so when the feed fails, with a way to read again', async ({
    page,
  }) => {
    await stubWorld(page, { feedStatus: 503 })
    await page.goto('/demo.html')
    const map = page.locator('#local')
    const chip = map.getByRole('button', { name: /1 feed not read/ })
    await expect(chip).toBeVisible()
    await chip.click()
    await expect(map.getByText(/Could not be read/)).toBeVisible()
    await expect(
      map.getByText(/https:\/\/gtfs\.example\/vehicle-positions/),
    ).toBeVisible()
    await expect(map.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  test('switches a collection on and off and tells the page which layers are on', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    const changes: unknown[] = []
    await page.exposeFunction('record', (detail: unknown) =>
      changes.push(detail),
    )
    await page.evaluate(() =>
      document
        .getElementById('local')!
        .addEventListener('odh-widget-change', (event) =>
          (window as unknown as { record: (d: unknown) => void }).record(
            (event as CustomEvent).detail,
          ),
        ),
    )
    const map = page.locator('#local')
    const rail = map.getByRole('complementary', { name: 'Collections' })
    await rail.getByText('Parking stations', { exact: true }).click()
    await expect
      .poll(() => changes)
      .toContainEqual({
        layers: ['sta-public-transport', live, 'parking-stations'],
      })
    await expect
      .poll(() =>
        seen.tiles.some((url) => url.includes('parking-stations.inventory')),
      )
      .toBe(true)
    await rail.getByText('Parking stations', { exact: true }).click()
    await expect
      .poll(() => changes)
      .toContainEqual({
        layers: ['sta-public-transport', live],
      })
  })

  test('speaks Italian when the page says so', async ({ page }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document.getElementById('local')!.setAttribute('lang', 'it'),
    )
    const map = page.locator('#local')
    await expect(map.getByRole('heading', { name: 'Collection' })).toBeVisible()
    await expect(
      map.getByRole('checkbox', { name: /Trasporto pubblico/ }),
    ).toBeVisible()
  })

  test('has no details panel when the page keeps them to itself', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() =>
      document.getElementById('local')!.setAttribute('detail', 'none'),
    )
    const map = page.locator('#local')
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('421')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '421' })
      .click()
    await expect(map.getByRole('dialog')).toBeHidden()
  })

  test('draws a dataset the page names even when its collection is not switched on', async ({
    page,
  }) => {
    const seen = await stubWorld(page)
    await page.goto('/demo.html')
    await page.evaluate(() => {
      const element = document.getElementById('local') as HTMLElement & {
        config: unknown
      }
      element.config = { layers: ['sta-public-transport.gtfs-static'] }
    })
    await expect
      .poll(() =>
        seen.tiles.some((url) =>
          url.includes('keys=sta-public-transport.gtfs-static'),
        ),
      )
      .toBe(true)
    const rail = page
      .locator('#local')
      .getByRole('complementary', { name: 'Collections' })
    await expect(
      rail.getByRole('checkbox', { name: /GTFS timetable/ }),
    ).toBeChecked()
  })

  test('draws the live vehicles on an empty base map when the base map cannot be had, and tells the page', async ({
    page,
  }) => {
    await stubWorld(page, { baseMapFails: true })
    await page.addInitScript(() => {
      document.addEventListener('odh-widget-error', (event) => {
        ;(window as { __errors?: unknown[] }).__errors ??= []
        ;(window as { __errors?: unknown[] }).__errors!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    await page.goto('/demo.html')
    const map = page.locator('#local')
    await expect(
      map.getByRole('button', { name: /Live · 3 vehicles/ }),
    ).toBeVisible()
    await expect(
      map.getByText('The base map could not be loaded'),
    ).toBeVisible()
    await expect(map.getByText('The map could not be loaded.')).toHaveCount(0)
    await map.getByRole('button', { name: 'Places' }).click()
    await expect(map.getByText('3 of 3 places in view')).toBeVisible()
    const errors = await page.evaluate(
      () => (window as { __errors?: { code?: string }[] }).__errors ?? [],
    )
    expect(errors.map((error) => error.code)).toContain('base-map')
  })
})

test.describe('the state of the element in the address of its page', () => {
  test('with url-prefix, writes the layers and the search, and reads them back after a reload', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto('/demo-url.html')
    const map = page.locator('#linked')
    const rail = map.getByRole('complementary', { name: 'Collections' })
    await expect(
      rail.getByRole('checkbox', { name: /Public transport/ }),
    ).toBeChecked()
    expect(new URL(page.url()).search).toBe('')

    await rail.getByText('Parking stations', { exact: true }).click()
    await expect
      .poll(() => new URL(page.url()).searchParams.get('m.layers'))
      .toBe('sta-public-transport,parking-stations')
    await rail.getByRole('searchbox').fill('park')
    await expect
      .poll(() => new URL(page.url()).searchParams.get('m.q'))
      .toBe('park')

    await page.reload()
    const again = page
      .locator('#linked')
      .getByRole('complementary', { name: 'Collections' })
    await expect(again.getByRole('searchbox')).toHaveValue('park')
    await expect(
      again.getByRole('checkbox', { name: /Parking stations/ }),
    ).toBeChecked()
  })

  test('with url-prefix, opens on the view of the address and keeps the other parameters', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.addInitScript(() => {
      document.addEventListener('odh-map-state', (event) => {
        ;(window as { __states?: unknown[] }).__states ??= []
        ;(window as { __states?: unknown[] }).__states!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    await page.goto('/demo-url.html?utm_source=mail&m.map=12/46.25/11.5#top')
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as { __states?: { zoom: number }[] }).__states?.at(-1)
              ?.zoom,
        ),
      )
      .toBeCloseTo(12, 1)
    const last = await page.evaluate(
      () =>
        (window as { __states?: { center: number[] }[] }).__states?.at(-1)
          ?.center,
    )
    expect(last?.[0]).toBeCloseTo(11.5, 2)
    expect(last?.[1]).toBeCloseTo(46.25, 2)

    await page
      .locator('#linked')
      .getByRole('complementary', { name: 'Collections' })
      .getByText('Parking stations', { exact: true })
      .click()
    await expect
      .poll(() => new URL(page.url()).searchParams.get('m.layers'))
      .toBe('sta-public-transport,parking-stations')
    const url = new URL(page.url())
    expect(url.searchParams.get('utm_source')).toBe('mail')
    expect(url.searchParams.get('m.map')).toBe('12/46.25/11.5')
    expect(url.hash).toBe('#top')
  })

  test('with url-prefix, a chosen place is in the address, Back closes it and a reload brings it back', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.goto(
      `/demo-url.html?m.layers=${encodeURIComponent('sta-public-transport,' + live)}`,
    )
    const map = page.locator('#linked')
    await expect(map.getByText(/3 vehicles/)).toBeVisible()
    await map.getByRole('button', { name: 'Places' }).click()
    await map
      .getByRole('searchbox', { name: 'Search places in view' })
      .fill('213')
    await map
      .getByRole('list', { name: 'Matching places' })
      .getByRole('button', { name: '213' })
      .click()
    await expect(
      map.getByRole('dialog').getByRole('heading', { name: '213' }),
    ).toBeVisible()
    await expect
      .poll(() => new URL(page.url()).searchParams.get('m.sel'))
      .toMatch(/^[^:]+:\d+$/)
    const chosen = new URL(page.url()).searchParams.get('m.sel')!

    await page.reload()
    await expect(
      page
        .locator('#linked')
        .getByRole('dialog')
        .getByRole('heading', { name: '213' }),
    ).toBeVisible()
    expect(new URL(page.url()).searchParams.get('m.sel')).toBe(chosen)

    await page.goBack()
    await expect(page.locator('#linked').getByRole('dialog')).toBeHidden()
    expect(new URL(page.url()).searchParams.get('m.sel')).toBeNull()
  })

  test('without url-prefix, writes nothing to the address and tells the page its state', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.addInitScript(() => {
      document.addEventListener('odh-map-state', (event) => {
        ;(window as { __states?: unknown[] }).__states ??= []
        ;(window as { __states?: unknown[] }).__states!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    await page.goto('/demo.html')
    const rail = page
      .locator('#local')
      .getByRole('complementary', { name: 'Collections' })
    await rail.getByText('Parking stations', { exact: true }).click()
    await rail.getByRole('searchbox').fill('park')
    await expect
      .poll(() =>
        page.evaluate(() =>
          (
            window as {
              __states?: { active: string[]; query: string }[]
            }
          ).__states?.at(-1),
        ),
      )
      .toMatchObject({
        active: ['sta-public-transport', live, 'parking-stations'],
        query: 'park',
      })
    await page.waitForTimeout(600)
    expect(new URL(page.url()).search).toBe('')
    expect(page.url()).toMatch(/\/demo\.html$/)
  })
  test('for a host with a router, takes the search from its options and moves with flyTo', async ({
    page,
  }) => {
    await stubWorld(page)
    await page.addInitScript(() => {
      document.addEventListener('odh-map-state', (event) => {
        ;(window as { __states?: unknown[] }).__states ??= []
        ;(window as { __states?: unknown[] }).__states!.push(
          (event as CustomEvent).detail,
        )
      })
    })
    await page.goto('/demo.html')
    const rail = page
      .locator('#local')
      .getByRole('complementary', { name: 'Collections' })
    await expect(rail.getByRole('searchbox')).toHaveValue('')
    await page.evaluate(() => {
      const element = document.getElementById('local') as HTMLElement & {
        config: unknown
      }
      element.config = { query: 'park' }
    })
    await expect(rail.getByRole('searchbox')).toHaveValue('park')
    await expect(
      rail.getByRole('checkbox', { name: /Public transport/ }),
    ).toHaveCount(0)

    await page.evaluate(() =>
      (
        document.getElementById('local') as HTMLElement & {
          flyTo(target: { center: [number, number]; zoom: number }): void
        }
      ).flyTo({ center: [11.9, 46.9], zoom: 10 }),
    )
    await expect
      .poll(() =>
        page.evaluate(() =>
          (
            window as { __states?: { zoom: number; query: string }[] }
          ).__states?.at(-1),
        ),
      )
      .toMatchObject({ zoom: 10, query: 'park' })
  })
})
