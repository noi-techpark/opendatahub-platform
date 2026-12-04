import type {
  ElementDefaults,
  ElementEnvironment,
} from '@opendatahub/config/node'

/** The catalog the element reads when the page names no `api-origin`, and the discovery it links to. */
export const environments: Record<
  ElementEnvironment,
  ElementDefaults<'apiUrl' | 'discoveryUrl'>
> = {
  local: {
    apiUrl: 'http://catalog.localhost:8800',
    discoveryUrl: 'http://discovery.localhost:8800',
  },
  test: {
    apiUrl: 'https://catalog.opendatahub.testingmachine.eu',
    discoveryUrl: 'https://discovery-v2.opendatahub.testingmachine.eu',
  },
  prod: {
    apiUrl: 'https://catalog.opendatahub.com',
    discoveryUrl: 'https://discovery.opendatahub.com',
  },
}
