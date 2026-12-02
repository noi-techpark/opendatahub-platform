import type { StoredData } from '@opendatahub/api'
import type { StoreWidgets } from '@opendatahub/config'
import { vi } from 'vitest'
import { SETTINGS_NAMESPACE } from '../src/settings/console-settings.ts'

/** The test store of the "Add to console" contract: its API, its CDN and one component. */
export const storeApi =
  'https://api.webcomponents.opendatahub.testingmachine.eu'
export const storeCdn =
  'https://cdn.webcomponents.opendatahub.testingmachine.eu'
export const carsharingId = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'
export const carsharingHash = `sha384-${'Z'.repeat(64)}`
/** The origin of the carsharing component's own frame on the test widget host. */
export const carsharingFrameOrigin = `https://${carsharingId}.console-widgets.opendatahub.testingmachine.eu`

export const storeWidgets: StoreWidgets = {
  origins: [storeCdn],
  apiUrl: storeApi,
  hostUrl:
    'https://*.console-widgets.opendatahub.testingmachine.eu/widget-host',
  storeUrl: 'https://webcomponents.opendatahub.testingmachine.eu',
  isolation: 'frame',
  blocked: [],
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

/** IAM's answer for the person's console settings, with store widgets turned on or off. */
export const storedSettings = (storeWidgets: boolean) => ({
  data: { schema: 1, updatedAt: '2026-12-01T10:00:00Z', storeWidgets },
  version: '"7"',
})

/**
 * A `getData` that answers the console settings with the person's opt-in and every other namespace
 * with `other`.
 */
export function withOptIn(
  optedIn: boolean,
  other: (namespace: string) => Promise<StoredData | undefined> = async () =>
    undefined,
) {
  return vi.fn(async (namespace: string) =>
    namespace === SETTINGS_NAMESPACE
      ? storedSettings(optedIn)
      : other(namespace),
  )
}
