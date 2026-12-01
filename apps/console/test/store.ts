import type { StoreWidgets } from '@opendatahub/config'

/** The test store of the "Add to console" contract: its API, its CDN and one component. */
export const storeApi =
  'https://api.webcomponents.opendatahub.testingmachine.eu'
export const storeCdn =
  'https://cdn.webcomponents.opendatahub.testingmachine.eu'
export const carsharingId = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'
export const carsharingHash = `sha384-${'Z'.repeat(64)}`

export const storeWidgets: StoreWidgets = {
  origins: [storeCdn],
  apiUrl: storeApi,
  hostUrl: 'https://console.opendatahub.testingmachine.eu/widget-host',
  storeUrl: 'https://webcomponents.opendatahub.testingmachine.eu',
  isolation: 'frame',
}

/** The store's descriptor of one version, as `GET /webcomponent/{uuid}/descriptor/{versionTag}` answers. */
export function descriptor(overrides: Record<string, unknown> = {}) {
  return {
    uuid: carsharingId,
    shortName: 'carsharing',
    title: 'Carsharing',
    hidden: false,
    authors: [{ name: 'Simon Dalvai', organization: 'NOI S.p.A' }],
    versionTag: 'c577cd12',
    releaseTimestamp: '2026-11-20T10:00:00Z',
    distSizeTotalKb: 564,
    tagName: 'carsharing-widget',
    scripts: [
      {
        file: 'carsharing.min.js',
        url: `${storeCdn}/dist/${carsharingId}/c577cd12/carsharing.min.js`,
        integrity: carsharingHash,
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
      {
        key: 'showAvailability',
        type: 'bool',
        label: 'Show availability',
        required: false,
        options: { default: false },
      },
    ],
    ...overrides,
  }
}
