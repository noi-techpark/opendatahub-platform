import { configureMap } from 'opendatahub-vue-design/map'
import { getConfig } from '@opendatahub/config'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// Imported only by the components that show a map, so the pages without one carry no map code.
configureMap({ workerUrl, styleUrl: getConfig().mapStyleUrl })
