import type { MapFeatureInput } from 'opendatahub-vue-design/map'
import { FeedError } from '../feed.ts'
import { vehiclesOfFeed } from './live-decode.ts'
import { WireReader } from './wire-reader.ts'

// The fields of gtfs-realtime.proto (transit_realtime) a vehicle on a map needs, by field number,
// read into the shape of the feed's JSON form. Anything else in the message is skipped, so a feed
// with more fields or a newer version reads the same. The wire reader is our own: a schema parsed
// at run time (protobufjs) needs `new Function`, which the script policy of the apps does not
// allow, and its reader alone weighs 13 KB gzipped in the one file the map element must stay.

type Fields = Record<string, unknown>
type Field = [name: string, type: Type]
type Type = 'string' | 'float' | 'varint' | 'status' | Schema
interface Schema {
  [number: number]: Field
}

const vehicleStatus = ['INCOMING_AT', 'STOPPED_AT', 'IN_TRANSIT_TO']

const vehiclePosition: Schema = {
  1: ['trip', { 1: ['trip_id', 'string'], 5: ['route_id', 'string'] }],
  2: [
    'position',
    {
      1: ['latitude', 'float'],
      2: ['longitude', 'float'],
      3: ['bearing', 'float'],
      5: ['speed', 'float'],
    },
  ],
  4: ['current_status', 'status'],
  5: ['timestamp', 'varint'],
  7: ['stop_id', 'string'],
  8: ['vehicle', { 1: ['id', 'string'], 2: ['label', 'string'] }],
}

const feedEntity: Schema = {
  1: ['id', 'string'],
  4: ['vehicle', vehiclePosition],
}

function read(reader: WireReader, type: Type): unknown {
  if (type === 'string') return reader.string()
  if (type === 'float') return reader.float()
  if (type === 'varint') return reader.varint()
  if (type === 'status') return vehicleStatus[reader.varint()]
  return message(reader.message(), type)
}

/** Reads a message to its end into an object, the fields the schema names and no others. */
function message(from: WireReader, schema: Schema): Fields {
  const into: Fields = {}
  while (from.more) {
    const { field, wire } = from.tag()
    const known = schema[field]
    if (known) into[known[0]] = read(from, known[1])
    else from.skip(wire)
  }
  return into
}

/** The vehicles of a GTFS-RT FeedMessage in its protobuf form, as `decodeGtfsRtJson` gives them for its JSON form. */
export function decodeGtfsRtProtobuf(bytes: Uint8Array): MapFeatureInput[] {
  const entity: Fields[] = []
  let header = false
  try {
    const reader = WireReader.of(bytes)
    while (reader.more) {
      const { field, wire } = reader.tag()
      if (field === 2) entity.push(message(reader.message(), feedEntity))
      else reader.skip(wire)
      header ||= field === 1
    }
  } catch {
    throw new FeedError('format')
  }
  // The header is required: an answer without one is not a feed, whatever it happened to parse as.
  if (!header) throw new FeedError('format')
  return vehiclesOfFeed({ entity })
}
