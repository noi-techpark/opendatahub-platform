import { expect, test, type Page } from '@playwright/test'

// The STA dataset of the local catalog lists its vehicle feeds from Open Data Hub's feed hosts. The
// specs answer those hosts with two fixed vehicles, so what they check does not depend on the buses.
const dataset = '/datasets/sta-public-transport'
const gtfsRt = 'sta-public-transport.gtfs-rt-vehicle-positions-json'
const protobuf = 'sta-public-transport.gtfs-rt-vehicle-positions-protobuf'
const siri = 'sta-public-transport.siri-vm'
const vehicleView = '15/46.8084/11.8111'

const gtfsRtFeed = {
  header: { gtfs_realtime_version: '2.0', timestamp: 1796067660 },
  entity: [
    {
      id: '6163',
      vehicle: {
        trip: { trip_id: 'trip-1', route_id: 'route-1' },
        vehicle: { id: '6163', label: 'V-401' },
        position: { latitude: 46.8084, longitude: 11.8111 },
        timestamp: 1796067612,
      },
    },
    {
      id: '6164',
      vehicle: {
        vehicle: { id: '6164', label: 'V-402' },
        position: { latitude: 46.8095, longitude: 11.8125 },
      },
    },
  ],
}

// One vehicle (bus-2, labelled Line 2, at 46.5 N 11.3 E) as a GTFS-RT FeedMessage.
const protobufFeed = Buffer.from(
  'CgUKAzIuMBIjCgJlMiIdEgoNAAA6QhXNzDRBQg8KBWJ1cy0yEgZMaW5lIDI=',
  'base64',
)

const siriFeed = `<?xml version="1.0" encoding="UTF-8"?>
<Siri xmlns="http://www.siri.org.uk/siri" version="2.0"><ServiceDelivery><VehicleMonitoringDelivery>
<VehicleActivity><RecordedAtTime>2026-11-30T10:00:00Z</RecordedAtTime><MonitoredVehicleJourney>
<LineRef>R1</LineRef><PublishedLineName>R1</PublishedLineName><VehicleRef>train-1</VehicleRef>
<VehicleLocation><Longitude>11.35</Longitude><Latitude>46.5</Latitude></VehicleLocation>
</MonitoredVehicleJourney></VehicleActivity></VehicleMonitoringDelivery></ServiceDelivery></Siri>`

const cors = { 'access-control-allow-origin': '*' }

/** Answers the feed hosts, and counts how many times each feed is read. */
async function serveFeeds(page: Page) {
  const reads = { gtfsRt: 0, protobuf: 0, siri: 0 }
  // The one address answers in the form the request asks for.
  await page.route('https://gtfs.api.opendatahub.com/**', (route) => {
    if (route.request().headers().accept?.includes('x-protobuf')) {
      reads.protobuf += 1
      return route.fulfill({
        body: protobufFeed,
        contentType: 'application/x-protobuf',
        headers: cors,
      })
    }
    reads.gtfsRt += 1
    return route.fulfill({ json: gtfsRtFeed, headers: cors })
  })
  await page.route('https://siri.api.opendatahub.com/**', (route) => {
    reads.siri += 1
    return route.fulfill({
      body: siriFeed,
      contentType: 'application/xml',
      headers: cors,
    })
  })
  return reads
}

const rail = (page: Page) =>
  page.getByRole('group', { name: 'Distributions on the map' })
const query = (page: Page) => new URL(page.url()).searchParams

// The design system's checkbox is a visually hidden input under its label, so a person clicks the label.
const label = (page: Page, name: string) =>
  rail(page).locator('label', { hasText: name })

// The map's live feeds are one chip, and its list of feeds opens under it.
const chip = (page: Page) => page.locator('[data-live-chip]')
const feeds = (page: Page) =>
  page.getByRole('list', { name: 'Live feeds of this map' })
async function openFeeds(page: Page) {
  if ((await chip(page).getAttribute('aria-expanded')) !== 'true') {
    await chip(page).click()
  }
  return feeds(page)
}
const feed = async (page: Page, name: string) =>
  (await openFeeds(page)).getByRole('listitem').filter({ hasText: name })

test.describe('the vehicle feeds of a dataset map', () => {
  test('are layers of the rail, on, and only the feeds the map cannot read stay listed', async ({
    page,
  }) => {
    await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    // The routes and the stops of the two networks, and three vehicle feeds.
    await expect(rail(page).getByRole('checkbox')).toHaveCount(7)
    for (const name of [
      'STA vehicle positions (GTFS-RT JSON)',
      'STA vehicle positions (GTFS-RT protobuf)',
      'STA vehicle monitoring (SIRI VM)',
    ]) {
      await expect(rail(page).getByRole('checkbox', { name })).toBeChecked()
    }
    await expect(
      rail(page).getByText('11 distributions · 5 on the map'),
    ).toBeVisible()
    await expect(rail(page).getByText('Not on the map')).toHaveCount(6)
    for (const name of [
      'STA service alerts (GTFS-RT JSON)',
      'STA trip updates (GTFS-RT JSON)',
      'STA situation exchange (SIRI SX)',
      'STA estimated timetables (SIRI ET)',
    ]) {
      await expect(
        rail(page).getByRole('listitem').filter({ hasText: name }),
      ).toContainText('Not on the map')
    }
  })

  test('are read while on and say how many vehicles they hold', async ({
    page,
  }) => {
    const reads = await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toHaveText(
      'Live · 3 feeds · 4 vehicles · just now',
    )
    await expect(
      await feed(page, 'STA vehicle positions (GTFS-RT JSON)'),
    ).toContainText('2 vehicles · just now')
    await expect(
      await feed(page, 'STA vehicle monitoring (SIRI VM)'),
    ).toContainText('1 vehicle · just now')
    expect(reads.gtfsRt).toBeGreaterThan(0)
    expect(reads.siri).toBeGreaterThan(0)
  })

  test('read a protobuf feed as bytes and say how many vehicles it holds', async ({
    page,
  }) => {
    const reads = await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toContainText('3 feeds')
    await expect(
      await feed(page, 'STA vehicle positions (GTFS-RT protobuf)'),
    ).toContainText('1 vehicle · just now')
    expect(reads.protobuf).toBeGreaterThan(0)
  })

  test('draw each vehicle as a callout with its label, and a click shows its details and keeps the selection in the URL', async ({
    page,
  }) => {
    await serveFeeds(page)
    await page.goto(`${dataset}/map?map=${vehicleView}`)
    await expect(chip(page)).toContainText('Live · 3 feeds')
    const map = page.getByRole('region', {
      name: 'Map of the distributions of this dataset',
    })
    await expect(map.getByText('V-401', { exact: true }).first()).toBeAttached()
    await expect(map.getByText('V-402', { exact: true }).first()).toBeAttached()
    // The vehicle is at the centre of the view, where a person points at its dot.
    const box = (await page.locator('canvas').first().boundingBox())!
    await expect(async () => {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await expect(page).toHaveURL(new RegExp(`sel=${gtfsRt}(:|%3A)6163`), {
        timeout: 1500,
      })
    }).toPass()
    const details = page.getByRole('dialog').filter({ hasText: 'V-401' })
    await expect(details).toContainText('STA vehicle positions (GTFS-RT JSON)')
    await expect(details).toContainText('Route id')
    await expect(
      details.getByRole('link', { name: 'Open this distribution' }),
    ).toHaveAttribute('href', `/distributions/${gtfsRt}`)

    await page.reload()
    await expect(
      page.getByRole('dialog').filter({ hasText: 'V-401' }),
    ).toBeVisible()
  })

  test('stop being read when turned off, which the URL says, and are read again when turned on', async ({
    page,
  }) => {
    const reads = await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toHaveText(/Live · 3 feeds · 4 vehicles/)
    await label(page, 'STA vehicle positions (GTFS-RT JSON)').click()
    await expect(
      rail(page).getByRole('checkbox', {
        name: /vehicle positions \(GTFS-RT JSON/i,
      }),
    ).not.toBeChecked()
    await expect(chip(page)).toHaveText(/Live · 2 feeds · 2 vehicles/)
    await expect(
      (await openFeeds(page)).getByText('STA vehicle positions (GTFS-RT JSON)'),
    ).toHaveCount(0)
    await expect(page).toHaveURL(/layers=/)
    expect(query(page).get('layers')).not.toContain(gtfsRt)
    expect(query(page).get('layers')).toContain(siri)
    const settled = reads.gtfsRt
    await page.waitForTimeout(1000)
    expect(reads.gtfsRt).toBe(settled)

    await label(page, 'STA vehicle positions (GTFS-RT JSON)').click()
    await expect(chip(page)).toHaveText(/Live · 3 feeds · 4 vehicles/)
    expect(reads.gtfsRt).toBeGreaterThan(settled)
    await expect.poll(() => query(page).get('layers')).toBeNull()
  })

  test('are not read once the person leaves the map', async ({ page }) => {
    const reads = await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toContainText('Live · 3 feeds')
    await page
      .getByRole('navigation', { name: 'Dataset sections' })
      .getByRole('link', { name: 'Overview' })
      .click()
    await expect(page).not.toHaveURL(/\/map/)
    const settled = reads.gtfsRt
    await page.waitForTimeout(1000)
    expect(reads.gtfsRt).toBe(settled)
  })
})

test.describe('the live status chip', () => {
  test('is one line over the map while closed, also at the width of a phone', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toContainText('Live · 3 feeds')
    const box = (await chip(page).boundingBox())!
    expect(box.height).toBeLessThan(44)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(375)
    await expect(feeds(page)).toBeHidden()
    await expect(chip(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('opens to the feeds on a click and closes on Escape, keeping its place', async ({
    page,
  }) => {
    await serveFeeds(page)
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toContainText('Live · 3 feeds')
    await chip(page).click()
    await expect(chip(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(feeds(page).getByRole('listitem')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await expect(feeds(page)).toBeHidden()
    await expect(chip(page)).toBeFocused()
  })

  test('warns on the chip of a feed it cannot read, says why in the list and reads again on request', async ({
    page,
  }) => {
    const reads = await serveFeeds(page)
    let failing = true
    await page.route('https://siri.api.opendatahub.com/**', (route) => {
      if (failing) return route.fulfill({ status: 503, headers: cors })
      reads.siri += 1
      return route.fulfill({
        body: siriFeed,
        contentType: 'application/xml',
        headers: cors,
      })
    })
    await page.goto(`${dataset}/map`)
    await expect(chip(page)).toContainText('1 feed not read')
    const failed = await feed(page, 'STA vehicle monitoring (SIRI VM)')
    await expect(failed).toContainText('Could not be read')
    failing = false
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(chip(page)).not.toContainText('not read')
    await expect(chip(page)).toContainText('4 vehicles')
  })
})

test.describe('the map of a vehicle feed', () => {
  test('is a tab of the distribution that draws the feed live and frames the vehicles', async ({
    page,
  }) => {
    await serveFeeds(page)
    await page.goto(`/distributions/${gtfsRt}`)
    const tabs = page.getByRole('navigation', { name: 'Distribution sections' })
    await tabs.getByRole('link', { name: 'Map' }).click()
    await expect(page).toHaveURL(new RegExp(`${gtfsRt}/map$`))
    await expect(
      page.getByRole('region', { name: 'Map of this distribution' }),
    ).toBeVisible()
    await expect(chip(page)).toHaveText('Live · 2 vehicles · just now')
    await expect(
      page.getByRole('button', { name: /^Places \(2\)/ }),
    ).toBeVisible()
    expect(query(page).get('map')).toBeNull()
  })

  test('is a tab of a protobuf feed as well', async ({ page }) => {
    await serveFeeds(page)
    await page.goto(`/distributions/${protobuf}/map`)
    await expect(chip(page)).toHaveText('Live · 1 vehicle · just now')
  })

  test('is a tab of a SIRI vehicle monitoring feed as well', async ({
    page,
  }) => {
    await serveFeeds(page)
    await page.goto(`/distributions/${siri}/map`)
    await expect(chip(page)).toHaveText('Live · 1 vehicle · just now')
  })

  test('is not offered for a feed it cannot draw', async ({ page }) => {
    await page.goto(
      '/distributions/sta-public-transport.gtfs-rt-service-alerts-json',
    )
    await expect(
      page.getByRole('navigation', { name: 'Distribution sections' }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('navigation', { name: 'Distribution sections' })
        .getByRole('link', { name: 'Map' }),
    ).toHaveCount(0)
  })
})
