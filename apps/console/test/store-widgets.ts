import { configureStoreWidgets } from '../src/dashboard/manifests.ts'

/** Where the environment of the specs keeps the map element, as the local ecosystem does. */
export const mapElementLocation = {
  url: 'http://webcomponents.localhost:8800/dist/00000000-0000-4000-8000-000000000000/1.0.0/odh-map-view.js',
  integrity: `sha384-${'A'.repeat(64)}`,
}

configureStoreWidgets({ mapElement: mapElementLocation })
