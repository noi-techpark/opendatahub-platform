import { expect, test, type Page } from '@playwright/test'
import { expectPicked } from './select.ts'
import { addRail, openAdvanced, overlap, placed } from './dashboard-support.ts'
import {
  addLink,
  chunked,
  chunkedScript,
  chunkUrl,
  descriptor,
  integrity,
  script,
  scriptUrl,
  setStoreOptIn,
  storeWidgetsOff,
  stubStore,
  widgetId,
  widgetVersion,
} from './store-support.ts'
import {
  captureBearer,
  putDashboard,
  resetDashboard,
  shot,
  signInAs,
  storedDashboard,
  withLanguages,
} from './support.ts'

// Widgets of the webcomponent store (docs/adr/0001). The local console runs them on; the specs of
// the switch turned off serve it a configuration that says off. Each group sets the persona's
// opt-in (IAM user data `console.settings`) before it signs in.
const persona = 'user'

const storeWidget = placed(
  's1',
  'store',
  { language: 'it' },
  { x: 0, y: 0, w: 6, h: 4 },
)
const withRef = {
  ...storeWidget,
  store: {
    id: widgetId,
    version: widgetVersion,
    tag: 'carsharing-widget',
    integrity: [integrity],
    title: 'Carsharing',
  },
}

test.describe.configure({ mode: 'serial' })

test.describe('store widgets', () => {
  // Wide enough for the rail to stand beside the dashboard, which keeps its wide layout.
  test.use({ viewport: { width: 1920, height: 1000 } })

  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
    await setStoreOptIn(browser, persona, null)
  })

  async function signIn(page: Page, path = '/') {
    const bearer = captureBearer(page)
    await signInAs(page, persona, path)
    return bearer
  }

  test.describe('switched on, not opted in', () => {
    test.beforeAll(async ({ browser }) => {
      test.setTimeout(120_000)
      await setStoreOptIn(browser, persona, null)
    })

    test('refuses the link for this account, keeps it through the Danger zone and continues once opted in', async ({
      page,
    }) => {
      await stubStore(page)
      await signIn(page, addLink())
      const refused = page.getByTestId('store-refused')
      await expect(
        refused.getByRole('heading', {
          name: 'Store widgets are off for your account',
        }),
      ).toBeVisible()
      await shot(page, 'store-opted-out-1280')
      await expect(refused).not.toContainText('OPENDATAHUB_')
      await expect(
        refused.getByRole('button', { name: 'Not now' }),
      ).toBeVisible()
      await refused
        .getByRole('link', { name: 'Turn on in your profile' })
        .click()
      await expect(page).toHaveURL(/\/profile\?return=.*#danger-zone$/)
      const zone = page.getByTestId('danger-zone')
      await expect(zone).toContainText('Turn this on to go back')
      await zone
        .getByRole('switch', {
          name: 'Widgets from the webcomponent store',
        })
        .click()
      const risks = page.getByRole('dialog', {
        name: 'Turn on widgets from the webcomponent store?',
      })
      await expect(risks).toContainText(
        'Other publishers make these widgets. Open Data Hub does not check them.',
      )
      await expect(risks.getByRole('listitem')).toHaveCount(2)
      await shot(page, 'store-danger-confirm-1280', false)
      await risks.getByRole('button', { name: 'Turn on', exact: true }).click()
      await expect(page).toHaveURL(/\/add\?/)
      await expect(
        page.getByRole('dialog', { name: 'Add Carsharing to your dashboard?' }),
      ).toContainText(integrity)
    })

    test('turns store widgets off at once and shows a saved one disabled', async ({
      page,
    }) => {
      const bearer = await signIn(page, '/profile')
      const toggle = page.getByTestId('danger-zone').getByRole('switch', {
        name: 'Widgets from the webcomponent store',
      })
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await shot(page, 'store-danger-zone-off-1280')
      await putDashboard(page, await bearer, [withRef])
      await page.goto('/')
      await expect(page.getByTestId('store-gate-notice')).toContainText(
        'Store widgets are off for your account',
      )
      await expect(page.locator('iframe')).toHaveCount(0)
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      await expect(
        page.getByRole('link', { name: /Browse widgets/ }),
      ).toHaveCount(0)
    })
  })

  test.describe('switched on', () => {
    test.beforeAll(async ({ browser }) => {
      test.setTimeout(120_000)
      await resetDashboard(browser, persona)
      await setStoreOptIn(browser, persona, true)
    })

    test('offers Browse widgets in the same tab, never store components in the rail', async ({
      page,
    }) => {
      await signIn(page)
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      const browse = page
        .getByRole('toolbar')
        .getByRole('link', { name: /Browse widgets/ })
      await expect(browse).not.toHaveAttribute('target')
      await page.getByRole('button', { name: 'Add widget' }).first().click()
      await expect(
        addRail(page).getByTestId('store-browse-card'),
      ).toContainText('Browse widgets')
      await expect(addRail(page)).not.toContainText('Carsharing')
    })

    test('asks once with one button, then adds the widget in the rail beside the dashboard and runs it sandboxed', async ({
      page,
    }) => {
      await stubStore(page)
      const bearer = await signIn(page, addLink())
      const confirm = page.getByRole('dialog', {
        name: 'Add Carsharing to your dashboard?',
      })
      await expect(confirm).toContainText(
        'From the webcomponent store · by Simon Dalvai, NOI S.p.A',
      )
      await expect(confirm).toContainText('not by Open Data Hub')
      await expect(confirm).toContainText('Add it only if you trust')
      await expect(confirm.getByRole('checkbox')).toHaveCount(0)
      await expect(
        confirm.getByRole('button', { name: 'Cancel' }),
      ).toBeFocused()
      // The facts of the widget are behind More details, closed until the person opens them.
      const details = confirm.getByRole('button', { name: 'More details' })
      await expect(details).toHaveAttribute('aria-expanded', 'false')
      await shot(page, 'store-confirm-1280', false)
      await details.click()
      await expect(confirm).toContainText('carsharing.min.js')
      await expect(confirm).toContainText(integrity)
      await expect(confirm).toContainText('language = de')
      await expect(confirm).not.toContainText('OPENDATAHUB_')
      await confirm.getByRole('button', { name: 'Trust and continue' }).click()

      await expect(page).toHaveURL(/\/$/)
      const rail = addRail(page)
      await expect(rail).toBeVisible()
      await expect(
        rail.getByRole('heading', { name: 'Carsharing' }),
      ).toBeVisible()
      await expect(rail).toContainText('From the webcomponent store · by')
      await expect(rail).not.toContainText('Trusted')
      const frame = page.locator('iframe[sandbox="allow-scripts"]')
      await expect(frame).toBeVisible()
      await expect(frame).toBeInViewport()
      expect(await overlap(frame, rail), 'beside the rail').toBe(false)
      await expect(
        page
          .frameLocator('iframe[sandbox="allow-scripts"]')
          .locator('carsharing-widget'),
      ).toContainText('Cars in de')
      // The Risky tag opens what the risk is; the options the link filled in are under Advanced.
      await rail.getByRole('button', { name: 'Risky' }).click()
      await expect(page.getByTestId('risky-popover')).toContainText(
        'not by Open Data Hub',
      )
      await shot(page, 'store-rail-popover-1280', false)
      // The popover stays inside the rail, whatever the width.
      for (const [width, height] of [
        [1920, 1000],
        [375, 812],
      ] as const) {
        await page.setViewportSize({ width, height })
        const popover = page.getByTestId('risky-popover')
        const [box, panel] = await Promise.all([
          popover.boundingBox(),
          rail.boundingBox(),
        ])
        expect(box!.x).toBeGreaterThanOrEqual(panel!.x)
        expect(box!.x + box!.width).toBeLessThanOrEqual(panel!.x + panel!.width)
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.y + box!.height).toBeLessThanOrEqual(height)
      }
      await page.setViewportSize({ width: 1920, height: 1000 })
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('risky-popover')).toHaveCount(0)
      await openAdvanced(rail)
      await expectPicked(rail.getByRole('combobox', { name: 'Language' }), 'de')
      await expect(rail).toContainText('Filled in from the store')
      await shot(page, 'store-rail-advanced-1280', false)
      await rail.getByRole('button', { name: 'Add to dashboard' }).click()
      await page
        .getByRole('toolbar')
        .getByRole('button', { name: 'Save' })
        .click()
      await expect(page.getByText('Dashboard saved.')).toBeVisible()
      const stored = (await storedDashboard(page, await bearer))!.doc.widgets
      expect(stored.find((w) => w.type === 'store')).toMatchObject({
        options: { language: 'de' },
      })
    })

    test('asks again for every widget: trust is not remembered', async ({
      page,
    }) => {
      await stubStore(page)
      await signIn(page, addLink())
      await page
        .getByRole('dialog', { name: 'Add Carsharing to your dashboard?' })
        .getByRole('button', { name: 'Trust and continue' })
        .click()
      await addRail(page).getByRole('button', { name: 'Cancel' }).click()
      await page.goto(addLink())
      await expect(
        page.getByRole('dialog', { name: 'Add Carsharing to your dashboard?' }),
      ).toBeVisible()
    })

    test('gets louder, and says trust anyway, when the store names no publisher', async ({
      page,
    }) => {
      await stubStore(page, descriptor({ authors: [] }))
      await signIn(page, addLink())
      const confirm = page.getByRole('dialog', {
        name: 'Add Carsharing to your dashboard?',
      })
      await expect(confirm).toContainText('The store does not say who made')
      await expect(
        confirm.getByRole('button', { name: 'Trust anyway and continue' }),
      ).toBeVisible()
      await shot(page, 'store-confirm-unnamed-1280', false)
    })

    test('asks before it opens a link of the widget, and names its host', async ({
      page,
    }) => {
      await stubStore(page)
      const bearer = await signIn(page)
      await putDashboard(page, await bearer, [withRef])
      await page.reload()
      await page
        .frameLocator('iframe[sandbox="allow-scripts"]')
        .getByRole('link', { name: 'Details' })
        .click()
      const question = page.getByRole('alertdialog', {
        name: 'Open a link from this widget?',
      })
      await expect(question).toContainText('example.org')
      const popup = page.waitForEvent('popup')
      await page.route('https://example.org/**', (route) =>
        route.fulfill({ status: 200, body: 'ok' }),
      )
      await question.getByRole('button', { name: 'Open' }).click()
      const opened = await popup
      expect(await opened.evaluate(() => window.opener)).toBeNull()
      await expect(question).toBeHidden()
    })

    test('does not run a module whose chunk the confirmed hashes do not name', async ({
      page,
    }) => {
      await stubStore(page, chunked, {
        [scriptUrl]: chunkedScript,
        [chunkUrl]: script,
      })
      const bearer = await signIn(page)
      await putDashboard(page, await bearer, [
        {
          ...withRef,
          store: {
            ...withRef.store,
            integrity: [chunked.scripts[0]!.integrity],
          },
        },
      ])
      await page.reload()
      await expect(page.locator('[data-widget-id="s1"]')).toContainText(
        'This widget could not be loaded',
      )
    })

    test('refuses a version whose script has no hash', async ({ page }) => {
      await stubStore(
        page,
        descriptor({
          scripts: [
            { file: 'x.js', url: scriptUrl, integrity: null, parameter: null },
          ],
        }),
      )
      await signIn(page, addLink())
      await expect(
        page.getByRole('dialog', {
          name: 'Add a widget from the webcomponent store?',
        }),
      ).toContainText('no integrity hash')
    })

    test('highlights the risky widgets in customisation mode', async ({
      page,
    }) => {
      await stubStore(page)
      const bearer = await signIn(page)
      await putDashboard(page, await bearer, [withRef])
      await page.reload()
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      const toggle = page.getByRole('button', { name: /Highlight risky/ })
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('[data-widget-id="s1"]')).toHaveClass(
        /ring-warning/,
      )
      await expect(
        page.locator('[data-widget-id="s1"]').getByText('Risky'),
      ).toBeVisible()
      await shot(page, 'store-highlight-1280', false)
    })
  })

  test.describe('switched off', () => {
    test('refuses the link with an explanation and loads nothing', async ({
      page,
    }) => {
      await storeWidgetsOff(page)
      const store: string[] = []
      page.on('request', (request) => {
        if (request.url().includes('/webcomponent/')) store.push(request.url())
      })
      await signIn(page, addLink())
      await expect(
        page.getByRole('heading', {
          name: 'Store widgets are not available here',
        }),
      ).toBeVisible()
      await expect(page.getByTestId('store-refused')).not.toContainText(
        'OPENDATAHUB_',
      )
      await shot(page, 'store-refused-1280')
      expect(store).toEqual([])
      await page.getByRole('button', { name: 'Go to my dashboard' }).click()
      await expect(page).toHaveURL(/\/$/)
    })

    test('shows a saved store widget disabled and offers no Browse widgets', async ({
      page,
    }) => {
      await storeWidgetsOff(page)
      const bearer = await signIn(page)
      await putDashboard(page, await bearer, [withRef])
      await page.reload()
      await expect(page.getByTestId('store-gate-notice')).toContainText(
        'Store widgets are switched off',
      )
      await expect(page.locator('iframe')).toHaveCount(0)
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      await expect(
        page.getByRole('link', { name: /Browse widgets/ }),
      ).toHaveCount(0)
      await shot(page, 'store-off-1280')
    })

    test('shows no Danger zone on the profile', async ({ page }) => {
      await storeWidgetsOff(page)
      await signIn(page, '/profile')
      await expect(
        page.getByRole('heading', { name: 'Your details' }),
      ).toBeVisible()
      await expect(page.getByTestId('danger-zone')).toHaveCount(0)
    })
  })
})
