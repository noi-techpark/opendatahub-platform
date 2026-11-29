import { layerIds, mapView, selection } from 'opendatahub-vue-design/url-state'

/**
 * The map's parameters in the address of every app of the platform (`docs/url-state.md` of the design
 * system lists them): one definition, so discovery, the console and the map element write the same
 * links. The design system's library holds codecs and the binding; these names are the platform's.
 */
export const mapUrlNames = {
  layers: 'layers',
  view: 'map',
  selection: 'sel',
} as const

/** The schema fields of the map's parameters, under `mapUrlNames`; spread into a view's schema. */
export const mapUrlFields = {
  [mapUrlNames.layers]: layerIds(),
  [mapUrlNames.view]: mapView(),
  [mapUrlNames.selection]: selection(),
}
