import { configureMap } from '@odh/design-system/map'
import { getConfig } from '@opendatahub/config'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// Imported only when the area dialog first opens, so the search page carries no map code.
configureMap({ workerUrl, styleUrl: getConfig().mapStyleUrl })

export { MapAreaFilter } from '@odh/design-system/map'
export type { AreaFilterValue } from '@odh/design-system/map'
