import { configureMap } from '@odh/design-system/map'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// Imported only when the area dialog first opens, so the search page carries no map code.
configureMap({ workerUrl })

export { MapAreaFilter } from '@odh/design-system/map'
export type { AreaFilterValue } from '@odh/design-system/map'
