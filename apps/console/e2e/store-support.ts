import { createHash } from 'node:crypto'
import { expect, type Browser, type Page } from '@playwright/test'
import { encodePayload } from '@opendatahub/pin'
import { consoleUrl } from './dashboard-support.ts'
import { captureBearer, iamUrl, signInAs } from './support.ts'

/** The local webcomponent store the console's compose service names (OPENDATAHUB_STORE_*). */
export const storeOrigin =
  process.env.STORE_ORIGIN ?? 'http://webcomponents.localhost:8800'
export const widgetId = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'
export const widgetVersion = 'c577cd12'
export const scriptUrl = `${storeOrigin}/dist/${widgetId}/${widgetVersion}/carsharing.min.js`

/** A store component small enough to read: it shows its attributes as text, and one link. */
export const script = `customElements.define('carsharing-widget', class extends HTMLElement {
  static observedAttributes = ['language', 'show-availability']
  connectedCallback() { this.render() }
  attributeChangedCallback() { this.render() }
  render() {
    const link = document.createElement('a')
    link.href = 'https://example.org/carsharing'
    link.textContent = 'Details'
    this.replaceChildren('Cars in ' + this.getAttribute('language') + ' ', link)
  }
})`

const sri = (body: string) =>
  `sha384-${createHash('sha384').update(body).digest('base64')}`

export const integrity = sri(script)

/** A component split in two files, as a bundler makes it: its chunk is in no descriptor. */
export const chunkUrl = `${storeOrigin}/dist/${widgetId}/${widgetVersion}/chunk.js`
export const chunkedScript = `import './chunk.js'`
export const chunked = descriptor({
  scripts: [
    {
      file: 'carsharing.min.js',
      url: scriptUrl,
      integrity: sri(chunkedScript),
      parameter: 'type="module"',
    },
  ],
})

const cors = { 'access-control-allow-origin': '*' }

export function descriptor(overrides: Record<string, unknown> = {}) {
  return {
    uuid: widgetId,
    shortName: 'carsharing',
    title: 'Carsharing',
    hidden: false,
    authors: [{ name: 'Simon Dalvai', organization: 'NOI S.p.A' }],
    versionTag: widgetVersion,
    distSizeTotalKb: 1,
    tagName: 'carsharing-widget',
    scripts: [
      {
        file: 'carsharing.min.js',
        url: scriptUrl,
        integrity,
        parameter: 'type="module"',
      },
    ],
    options: [
      {
        key: 'language',
        type: 'select',
        label: 'Language',
        required: false,
        options: { values: ['en', 'it', 'de'], default: 'en' },
      },
    ],
    ...overrides,
  }
}

/**
 * Answers the store's descriptor and serves its script from the page, so the specs depend on no
 * published component. Requests of the host frame are answered too.
 */
export async function stubStore(
  page: Page,
  body = descriptor(),
  files: Record<string, string> = { [scriptUrl]: script },
) {
  await page.route(`${storeOrigin}/webcomponent/**`, (route) =>
    route.fulfill({ status: 200, headers: cors, json: body }),
  )
  for (const [url, source] of Object.entries(files)) {
    await page.route(url, (route) =>
      route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'text/javascript',
        body: source,
      }),
    )
  }
}

/** Serves the console a configuration with store widgets switched off, as production has it. */
export async function storeWidgetsOff(page: Page) {
  await page.route(`${consoleUrl}/config.js`, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(
      '"storeWidgets":"on"',
      '"storeWidgets":"off"',
    )
    await route.fulfill({ response, body })
  })
}

/** The "Add to console" link the store opens. */
export const addLink = (options: Record<string, string> = { language: 'de' }) =>
  `/add?${new URLSearchParams({
    v: '1',
    source: 'store',
    id: widgetId,
    version: widgetVersion,
    options: encodePayload(options),
  })}`

const settingsUrl = `${iamUrl}/v1/me/data/console.settings`

/**
 * Sets the persona's opt-in to store widgets as the Danger zone stores it, or forgets it (`null`), so
 * the next sign-in reads it anew.
 */
export async function setStoreOptIn(
  browser: Browser,
  persona: string,
  storeWidgets: boolean | null,
) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const bearer = captureBearer(page)
    await signInAs(page, persona)
    const headers = { Authorization: await bearer }
    if (storeWidgets === null) {
      await page.request.delete(settingsUrl, { headers })
      return
    }
    const response = await page.request.put(settingsUrl, {
      headers,
      data: { schema: 1, updatedAt: new Date().toISOString(), storeWidgets },
    })
    expect(response.ok()).toBe(true)
  } finally {
    await context.close()
  }
}
