import type { AppConfig, TrustedStorePin } from '@opendatahub/config'
import { configureTrustedWidgets } from '../src/dashboard/manifests.ts'
import { config } from './support.ts'

/** Where the environment of the specs pins the map element, as the local ecosystem does. */
export const mapPin: TrustedStorePin = {
  id: '00000000-0000-4000-8000-000000000000',
  version: '1.0.0',
  scripts: [
    {
      url: 'http://webcomponents.localhost:8800/dist/00000000-0000-4000-8000-000000000000/1.0.0/odh-map-view.js',
      integrity: `sha384-${'A'.repeat(64)}`,
    },
  ],
}

/** Configures the trusted widgets for the environment of the specs, with these pins. */
export const configureSpecWidgets = (
  environment: Partial<AppConfig> = {},
): void => configureTrustedWidgets({ ...config, ...environment })

configureSpecWidgets({ trustedStoreWidgets: { 'odh-map-view': mapPin } })
