import type { Options } from '@odh/widgets/core'
import { normalizeOptions } from '@odh/widgets/core'
import type { WidgetManifest } from './types.ts'

/** A small working example per widget, from data that exists in the public APIs; the rest are the schema's defaults. */
const examples: Record<string, Options> = {
  'odh-timeseries-chart': {
    stationType: 'ParkingStation',
    stations: ['105', '106'],
    dataType: 'free',
  },
  'odh-databrowser-links': {
    buttons: [
      { label: 'Parking stations', dataset: 'mobility/ParkingStation' },
      { label: 'Accommodation', dataset: 'tourism/Accommodation' },
    ],
  },
}

/** The options a widget starts with when added from the catalogue. */
export function starterOptions(manifest: WidgetManifest): Options {
  return normalizeOptions(manifest.options, examples[manifest.id] ?? {}).options
}
