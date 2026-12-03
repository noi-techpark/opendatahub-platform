import { expect, test, type Page } from '@playwright/test'
import {
  addRail,
  links,
  stubBaseMap,
  stubTimeseriesApi,
} from './dashboard-support.ts'
import { resetDashboard, signInAs, withLanguages } from './support.ts'

// The console's text and the widgets' text follow the person's language, set in IAM.
const persona = 'iam-admin'

const texts = {
  it: {
    welcome: /Bentornato/,
    customise: 'Personalizza la dashboard',
    tools: 'I miei strumenti',
    standard: 'Questa è la dashboard standard.',
    addWidget: 'Aggiungi widget',
    catalogue: 'Aggiungi un widget',
    chartTitle: 'Grafico di serie temporali',
    cursor: 'Cursore del tempo',
    layout: 'Layout',
    sectionTitle: 'Titolo di sezione',
    pinSource: 'Da Analytics · Grafico',
    optionPeriod: 'Periodo',
  },
  de: {
    welcome: /Willkommen zurück/,
    customise: 'Dashboard anpassen',
    tools: 'Meine Werkzeuge',
    standard: 'Das ist das Standard-Dashboard.',
    addWidget: 'Widget hinzufügen',
    catalogue: 'Widget hinzufügen',
    chartTitle: 'Zeitreihendiagramm',
    cursor: 'Zeitcursor',
    layout: 'Layout',
    sectionTitle: 'Abschnittstitel',
    pinSource: 'Aus Analytics · Diagramm',
    optionPeriod: 'Zeitraum',
  },
} as const

for (const [locale, words] of Object.entries(texts)) {
  test.describe(`the dashboard in ${locale}`, () => {
    withLanguages(test, [persona], locale)

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(120_000)
      await resetDashboard(browser, persona)
    })
    test.afterAll(async ({ browser }) => {
      test.setTimeout(120_000)
      await resetDashboard(browser, persona)
    })

    const frame = (page: Page, name: string) =>
      page.getByRole('main').getByRole('region', { name, exact: true })

    test('speaks the person language in the page, the catalogue, the options and the widgets', async ({
      page,
    }) => {
      await stubTimeseriesApi(page)
      await stubBaseMap(page)
      await signInAs(page, persona)
      await expect(
        page.getByRole('heading', { level: 1, name: words.welcome }),
      ).toBeVisible()
      await expect(frame(page, words.tools)).toBeVisible()
      await expect(page.getByText(words.standard)).toBeVisible()

      await page.getByRole('button', { name: words.customise }).click()
      await page.getByRole('button', { name: words.addWidget }).first().click()
      const drawer = addRail(page)
      await expect(drawer).toContainText(words.catalogue)
      await expect(
        drawer.getByRole('heading', { level: 3, name: words.sectionTitle }),
      ).toBeVisible()
      await expect(
        drawer.getByRole('radio', { name: words.layout }),
      ).toBeVisible()
      await expect(
        drawer.getByRole('heading', { level: 3, name: words.chartTitle }),
      ).toBeVisible()
      await drawer
        .getByRole('button', { name: new RegExp(words.chartTitle) })
        .click()
      const draft = page
        .locator('[data-widget-id]')
        .locator('odh-timeseries-chart')
      await expect(draft).toHaveAttribute('lang', locale)
      await expect(
        draft.getByRole('slider', { name: words.cursor }),
      ).toBeVisible()
      await expect(drawer.getByLabel(words.optionPeriod)).toBeVisible()
    })

    test('words the pin rail in the person language', async ({ page }) => {
      await stubTimeseriesApi(page)
      await signInAs(page, persona)
      await expect(
        page.getByRole('heading', { level: 1, name: words.welcome }),
      ).toBeVisible()
      await page.goto(links.chart)
      const drawer = addRail(page)
      await expect(drawer).toContainText(words.pinSource)
      await expect(
        page.locator('[data-widget-id] odh-timeseries-chart').last(),
      ).toHaveAttribute('lang', locale)
    })
  })
}
