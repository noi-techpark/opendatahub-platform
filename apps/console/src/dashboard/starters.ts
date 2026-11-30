import type { Options } from '@opendatahub/widgets/core'
import { normalizeOptions } from '@opendatahub/widgets/core'
import type { WidgetManifest } from './types.ts'

/** Two real tables of the Databrowser, as the standard dashboard's shortcuts. */
export const tableExamples: Record<
  'parking' | 'accommodation',
  { label: string; dataset: string }
> = {
  parking: { label: 'Parking stations', dataset: 'mobility/ParkingStation' },
  accommodation: { label: 'Accommodation', dataset: 'tourism/Accommodation' },
}

/** A small working example per widget, from data that exists in the public APIs; the rest are the schema's defaults. */
const examples: Record<string, Options> = {
  'odh-timeseries-chart': {
    stationType: 'ParkingStation',
    stations: ['105', '106'],
    dataType: 'free',
  },
  'console.link': { label: 'Open Data Hub' },
}

/**
 * The options a widget starts with when added from the catalogue. `overrides` holds what the
 * caller knows and the examples cannot: a placeholder heading and note in the person's language,
 * an address of the environment.
 */
export function starterOptions(
  manifest: WidgetManifest,
  overrides: Record<string, Options> = {},
): Options {
  const example = { ...examples[manifest.id], ...overrides[manifest.id] }
  return normalizeOptions(manifest.options, example).options
}
