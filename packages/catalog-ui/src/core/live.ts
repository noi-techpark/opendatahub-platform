import type { Distribution } from './types.ts'
import { httpUrl } from './url.ts'

export const pollInterval = 20_000

/** Above this a feed is no longer cheap to poll from a browser every 20 s. */
export const maxFeedBytes = 3_000_000

export interface LiveFeed {
  url: string
  accept: string
  format: 'json' | 'xml'
}

const maxSampleCharacters = 12_000
const sampledEntities = 3

function baseMediaType(mediaType: string) {
  return mediaType.split(';')[0]!.trim().toLowerCase()
}

/**
 * Whether a feed shows a live sample depends on its standard, media type and nature only: GTFS-RT
 * as JSON and SIRI vehicle monitoring as XML. Protobuf feeds are not text to sample: they stay
 * with the access instructions here, and the map reads them as `protobufFeed`.
 */
export function liveFeed(
  distribution: Pick<
    Distribution,
    'standard' | 'mediaType' | 'nature' | 'accessURL'
  >,
): LiveFeed | undefined {
  if (distribution.nature !== 'realtime') return undefined
  const url = httpUrl(distribution.accessURL)
  if (!url) return undefined
  const mediaType = baseMediaType(distribution.mediaType)
  const { name, entity } = distribution.standard
  if (name === 'gtfs-rt' && mediaType === 'application/json') {
    return { url, accept: mediaType, format: 'json' }
  }
  const vehicleMonitoring = entity === 'VM' || entity === 'VehicleMonitoring'
  if (
    name === 'siri' &&
    vehicleMonitoring &&
    (mediaType === 'application/xml' || mediaType === 'text/xml')
  ) {
    return { url, accept: mediaType, format: 'xml' }
  }
  return undefined
}

/** A GTFS-RT feed in its protobuf form: bytes a map decodes, which a page cannot show as a sample. */
export function protobufFeed(
  distribution: Pick<
    Distribution,
    'standard' | 'mediaType' | 'nature' | 'accessURL'
  >,
): { url: string; accept: string } | undefined {
  if (distribution.nature !== 'realtime') return undefined
  const url = httpUrl(distribution.accessURL)
  const accept = baseMediaType(distribution.mediaType)
  if (!url || distribution.standard.name !== 'gtfs-rt') return undefined
  return accept === 'application/x-protobuf' ? { url, accept } : undefined
}

export interface LiveSample {
  text: string
  /** Entities in the feed, when it lists them (GTFS-RT). */
  count?: number
  /** How many of them the text holds. */
  shown?: number
  /** Whether the text is a part of the payload. */
  truncated: boolean
}

function clip(text: string) {
  if (text.length <= maxSampleCharacters) return { text, truncated: false }
  return { text: `${text.slice(0, maxSampleCharacters)}…`, truncated: true }
}

/** A sample small enough to read: the first entities of a GTFS-RT feed, or the head of an XML payload. */
export function sampleOf(
  payload: string,
  format: LiveFeed['format'],
): LiveSample {
  if (format === 'xml') return clip(payload.trim())
  const parsed: unknown = JSON.parse(payload)
  const entities =
    parsed && typeof parsed === 'object' && 'entity' in parsed
      ? (parsed as { entity: unknown }).entity
      : undefined
  if (!Array.isArray(entities)) return clip(JSON.stringify(parsed, null, 2))
  const head = {
    ...(parsed as object),
    entity: entities.slice(0, sampledEntities),
  }
  const sample = clip(JSON.stringify(head, null, 2))
  return {
    ...sample,
    count: entities.length,
    shown: head.entity.length,
    truncated: sample.truncated || entities.length > sampledEntities,
  }
}
