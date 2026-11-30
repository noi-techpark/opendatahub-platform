import { expect, test, type Page } from '@playwright/test'
import { stubBaseMap, stubTimeseriesApi, links } from './dashboard-support.ts'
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
    pinSource: 'Da Analytics.',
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
    pinSource: 'Von Analytics.',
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
      const drawer = page.getByRole('dialog', { name: words.catalogue })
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
      const preview = drawer.getByRole('group').locator('odh-timeseries-chart')
      await expect(preview).toHaveAttribute('lang', locale)
      await expect(
        preview.getByRole('slider', { name: words.cursor }),
      ).toBeVisible()
      await drawer
        .getByRole('button')
        .filter({ hasText: /^(Aggiungi alla|Zum)/ })
        .click()
      const configure = page
        .getByRole('dialog')
        .filter({ hasText: words.chartTitle })
      await expect(configure.getByLabel(words.optionPeriod)).toBeVisible()
    })

    test('words the pin drawer in the person language', async ({ page }) => {
      await stubTimeseriesApi(page)
      await signInAs(page, persona)
      await expect(
        page.getByRole('heading', { level: 1, name: words.welcome }),
      ).toBeVisible()
      await page.goto(links.chart)
      const drawer = page.getByRole('dialog', { name: words.catalogue })
      await expect(drawer).toContainText(words.pinSource)
      await expect(
        drawer.getByRole('group').locator('odh-timeseries-chart'),
      ).toHaveAttribute('lang', locale)
    })
  })
}
