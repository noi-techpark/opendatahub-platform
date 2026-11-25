import type { Options } from '@odh/widgets/core'
import { normalizeOptions } from '@odh/widgets/core'
import type { WidgetManifest } from './types.ts'

/** Two real tables of the Databrowser, as the standard dashboard's shortcuts and as the catalogue's example. */
export const linkExamples: Record<'parking' | 'accommodation', Options> = {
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
  'console.databrowser-link': linkExamples.parking,
}

/**
 * The options a widget starts with when added from the catalogue. `texts` holds what a person
 * would otherwise start from an empty field with, in their language: a placeholder heading and note.
 */
export function starterOptions(
  manifest: WidgetManifest,
  texts: Record<string, Options> = {},
): Options {
  const example = { ...examples[manifest.id], ...texts[manifest.id] }
  return normalizeOptions(manifest.options, example).options
}
