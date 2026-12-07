import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { validBbox } from '../geo.ts'
import { liveFeed, pollInterval, protobufFeed } from '../live.ts'
import { humanize, labelIn, localized } from '../text.ts'
import { splitEntries, type EntryTitles } from './entries.ts'
import { layerColor, layerInitial } from './layer-colors.ts'
import type {
  Collection,
  CollectionSummary,
  Dataset,
  DatasetSummary,
  Language,
  Nature,
  Preview,
  StandardName,
} from '../types.ts'

/** What a layer carries back in every event and slot: where its records come from. */
export interface LayerMeta {
  collectionId: string
  datasetId?: string
  standard?: StandardName
  nature?: Nature
}

export type LiveKind = 'gtfs-rt-json' | 'gtfs-rt-protobuf' | 'siri-vm-xml'

/** A feed the page reads itself, on the schedule of ADR 0019, into the live layer `layerId`. */
export interface LiveFeedSpec {
  layerId: string
  url: string
  kind: LiveKind
  intervalMs: number
}

export interface MapLayers {
  layers: MapLayerSpec[]
  live: LiveFeedSpec[]
  /** For each layer that is drawn as several (a transit preview's routes and stops), the ids of those layers; the others are not here. */
  members: Record<string, string[]>
}

export interface MapLayersInput {
  /** Each becomes a tiles layer, or a live layer when it is a vehicle feed a browser can read. */
  datasets?: Dataset[]
  /** Each becomes one tiles layer of the collection's merged preview, its datasets the children. */
  collections?: Array<Collection | CollectionSummary>
}

export interface MapLayersOptions {
  lang: Language
  /** What the legend calls the entries of a preview that is drawn as several layers. */
  entryTitles: EntryTitles
}

/** The vehicle feeds a browser can read: GTFS-RT VehiclePosition as JSON or protobuf, SIRI vehicle monitoring as XML. */
export function liveKindOf(
  dataset: Pick<Dataset, 'standard' | 'mediaType' | 'nature' | 'accessURL'>,
): { url: string; kind: LiveKind } | undefined {
  const feed = liveFeed(dataset)
  if (feed?.format === 'xml') return { url: feed.url, kind: 'siri-vm-xml' }
  if (dataset.standard.entity !== 'VehiclePosition') return undefined
  if (feed) return { url: feed.url, kind: 'gtfs-rt-json' }
  const bytes = protobufFeed(dataset)
  return bytes ? { url: bytes.url, kind: 'gtfs-rt-protobuf' } : undefined
}

/** The dataset ids a collection's merged tile URL draws, from its `keys` parameter. */
export function previewKeys(tiles: string): string[] {
  const found = /[?&]keys=([^&]*)/.exec(tiles)
  if (!found) return []
  return decodeURIComponent(found[1]!)
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
}

function tilesSource(preview: Preview, bbox: number[] | undefined) {
  return {
    type: 'tiles' as const,
    url: preview.tiles,
    layers: preview.layers,
    minzoom: preview.minzoom,
    maxzoom: preview.maxzoom,
    ...(validBbox(bbox) ? { bounds: bbox } : {}),
    serverClustering: true,
  }
}

function collectionLayer(
  collection: Collection | CollectionSummary,
  options: MapLayersOptions,
): MapLayerSpec | undefined {
  const { preview } = collection
  if (!preview) return undefined
  const summaries = 'datasets' in collection ? (collection.datasets ?? []) : []
  const children = previewKeys(preview.tiles).map((key): MapLayerSpec => {
    const known = summaries.find((item) => item.id === key)
    const meta: LayerMeta = {
      collectionId: collection.id,
      datasetId: key,
      ...(known ? { standard: known.standard.name, nature: known.nature } : {}),
    }
    return {
      id: key,
      title: known
        ? (labelIn(known.title, options.lang) ?? key)
        : humanize(key.slice(key.indexOf('.') + 1).replaceAll('.', ' ')),
      kind: key,
      meta,
    }
  })
  return {
    id: collection.id,
    title: localized(collection.detail, options.lang).title,
    kind: collection.id,
    ...(children.length > 0 ? { children } : {}),
    source: tilesSource(preview, collection.bbox),
    meta: { collectionId: collection.id } satisfies LayerMeta,
  }
}

/** What a dataset has to say for its feed to be drawn: the summary of a collection's list says all of it. */
export type LiveSubject = Pick<
  Dataset,
  'id' | 'collectionId' | 'standard' | 'mediaType' | 'nature' | 'accessURL'
>

/**
 * The live layer of a vehicle feed a browser can read and the feed to poll for it, or nothing for
 * any other dataset. The layer starts without positions; the page that polls fills it.
 */
export function liveLayer(
  dataset: LiveSubject,
  title: string,
): { layer: MapLayerSpec; live: LiveFeedSpec } | undefined {
  const feed = liveKindOf(dataset)
  if (!feed) return undefined
  const meta: LayerMeta = {
    collectionId: dataset.collectionId,
    datasetId: dataset.id,
    standard: dataset.standard.name,
    nature: dataset.nature,
  }
  return {
    layer: {
      id: dataset.id,
      title,
      kind: dataset.id,
      source: { type: 'live', features: [] },
      meta,
    },
    live: {
      layerId: dataset.id,
      url: feed.url,
      kind: feed.kind,
      intervalMs: pollInterval,
    },
  }
}

/** The realtime datasets of a list whose feed a browser can read and that are not retired. */
export function liveCandidates<
  T extends LiveSubject & Pick<DatasetSummary, 'lifecycle'>,
>(datasets: T[]): T[] {
  return datasets.filter(
    (item) => item.lifecycle !== 'retired' && liveKindOf(item) !== undefined,
  )
}

function datasetLayer(
  dataset: Dataset,
  options: MapLayersOptions,
): { layer: MapLayerSpec; live?: LiveFeedSpec } | undefined {
  const title = localized(dataset.detail, options.lang).title
  const { preview, bbox } = dataset.enhancement
  if (preview) {
    const meta: LayerMeta = {
      collectionId: dataset.collectionId,
      datasetId: dataset.id,
      standard: dataset.standard.name,
      nature: dataset.nature,
    }
    return {
      layer: {
        id: dataset.id,
        title,
        kind: dataset.id,
        source: tilesSource(preview, bbox),
        meta,
      },
    }
  }
  return liveLayer(dataset, title)
}

function colored(layers: MapLayerSpec[]): MapLayerSpec[] {
  let index = 0
  const paint = (layer: MapLayerSpec): MapLayerSpec => {
    const own = index++
    const children = layer.children?.map(paint)
    return {
      ...layer,
      color: layerColor(own),
      initial: layerInitial(own),
      ...(children ? { children } : {}),
    }
  }
  return layers.map(paint)
}

/**
 * The layers of a map from what the catalog says, and the live feeds the page has to read for
 * them. A static dataset with tiles is a tiles layer, a collection's merged preview one tiles
 * layer with the datasets as children, a vehicle feed a live layer, and anything else
 * nothing. A tiles layer whose preview has routes or stops is several layers, one for each
 * (`splitEntries`), with their ids in `members`. Layer ids are dataset ids and collection ids,
 * with an entry's key after a `/`, so a selection is `<layer id>:<record id>`; a later layer with
 * a taken id is dropped.
 */
export function datasetLayers(
  input: MapLayersInput,
  options: MapLayersOptions,
): MapLayers {
  const layers: MapLayerSpec[] = []
  const live: LiveFeedSpec[] = []
  const members: Record<string, string[]> = {}
  const taken = new Set<string>()
  const add = (layer: MapLayerSpec | undefined) => {
    if (!layer || taken.has(layer.id)) return false
    const parts = splitEntries(layer, options.entryTitles)
    if (parts.some((part) => taken.has(part.id))) return false
    taken.add(layer.id)
    for (const part of parts) taken.add(part.id)
    layers.push(...parts)
    if (parts.length > 1 || parts[0]!.id !== layer.id) {
      members[layer.id] = parts.map((part) => part.id)
    }
    return true
  }
  for (const collection of input.collections ?? []) {
    const layer = collectionLayer(collection, options)
    if (layer?.children?.some((child) => taken.has(child.id))) continue
    add(layer)
    layer?.children?.forEach((child) => taken.add(child.id))
  }
  for (const dataset of input.datasets ?? []) {
    const made = datasetLayer(dataset, options)
    if (made && add(made.layer) && made.live) live.push(made.live)
  }
  return { layers: colored(layers), live, members }
}
