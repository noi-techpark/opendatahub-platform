import { expect, test, type Page } from '@playwright/test'
import { addRail, placed } from './dashboard-support.ts'
import {
  addLink,
  chunked,
  chunkedScript,
  chunkUrl,
  descriptor,
  integrity,
  script,
  scriptUrl,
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
// the switch turned off serve it a configuration that says off.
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
  withLanguages(test, [persona])

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000)
    await resetDashboard(browser, persona)
  })

  async function signIn(page: Page, path = '/') {
    const bearer = captureBearer(page)
    await signInAs(page, persona, path)
    return bearer
  }

  test.describe('switched on', () => {
    test('offers Browse widgets in a new tab, never store components in the rail', async ({
      page,
    }) => {
      await signIn(page)
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      const browse = page
        .getByRole('toolbar')
        .getByRole('link', { name: /Browse widgets/ })
      await expect(browse).toHaveAttribute('target', '_blank')
      await page.getByRole('button', { name: 'Add widget' }).first().click()
      await expect(addRail(page)).toContainText('Browse widgets')
      await expect(addRail(page)).not.toContainText('Carsharing')
    })

    test('confirms the script and its risks, then adds the widget prefilled and runs it sandboxed', async ({
      page,
    }) => {
      await stubStore(page)
      const bearer = await signIn(page, addLink())
      const confirm = page.getByRole('dialog', {
        name: 'Add a widget from the webcomponent store?',
      })
      await expect(confirm).toContainText('carsharing.min.js')
      await expect(confirm).toContainText(integrity)
      await expect(confirm).toContainText('Risky')
      await shot(page, 'store-confirm-1280', false)
      const proceed = confirm.getByRole('button', {
        name: 'Continue to add flow',
      })
      await expect(proceed).toBeDisabled()
      await confirm.getByText('I understand the risks').click()
      await proceed.click()

      await expect(page).toHaveURL(/\/$/)
      const rail = addRail(page)
      await expect(rail).toContainText('Prefilled from the webcomponent store')
      await expect(rail.getByLabel('Language')).toHaveValue('de')
      const frame = page.locator('iframe[sandbox="allow-scripts"]')
      await expect(frame).toBeVisible()
      await expect(
        page
          .frameLocator('iframe[sandbox="allow-scripts"]')
          .locator('carsharing-widget'),
      ).toContainText('Cars in de')
      await shot(page, 'store-prefilled-1280', false)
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
          name: 'This console does not accept store widgets',
        }),
      ).toBeVisible()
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
      await expect(page.getByTestId('store-widget-off')).toContainText(
        'Store widgets are switched off',
      )
      await expect(page.locator('iframe')).toHaveCount(0)
      await page.getByRole('button', { name: 'Customise dashboard' }).click()
      await expect(
        page.getByRole('link', { name: /Browse widgets/ }),
      ).toHaveCount(0)
      await shot(page, 'store-off-1280')
    })
  })
})
