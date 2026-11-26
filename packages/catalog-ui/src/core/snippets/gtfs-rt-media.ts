import type { Target } from './types.ts'

/** The GTFS Realtime API picks the format from `Accept`; the catalog registers one distribution per format with the same URL. */
export const gtfsRtProtobuf = 'application/x-protobuf'
export const gtfsRtJson = 'application/json'

export const isProtobuf = (d: Target) => d.mediaType === gtfsRtProtobuf
