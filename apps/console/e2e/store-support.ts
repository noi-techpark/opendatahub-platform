import { createHash } from 'node:crypto'
import type { Page } from '@playwright/test'
import { encodePayload } from '@opendatahub/pin'
import { consoleUrl } from './dashboard-support.ts'

/** The local webcomponent store the console's compose service names (OPENDATAHUB_STORE_*). */
export const storeOrigin =
  process.env.STORE_ORIGIN ?? 'http://webcomponents.localhost:8800'
export const widgetId = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'
export const widgetVersion = 'c577cd12'
export const scriptUrl = `${storeOrigin}/dist/${widgetId}/${widgetVersion}/carsharing.min.js`

/** A store component small enough to read: it shows its attributes as text. */
export const script = `customElements.define('carsharing-widget', class extends HTMLElement {
  static observedAttributes = ['language', 'show-availability']
  connectedCallback() { this.render() }
  attributeChangedCallback() { this.render() }
  render() { this.textContent = 'Cars in ' + this.getAttribute('language') }
})`

export const integrity = `sha384-${createHash('sha384').update(script).digest('base64')}`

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
export async function stubStore(page: Page, body = descriptor()) {
  await page.route(`${storeOrigin}/webcomponent/**`, (route) =>
    route.fulfill({ status: 200, headers: cors, json: body }),
  )
  await page.route(scriptUrl, (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'text/javascript',
      body: script,
    }),
  )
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
