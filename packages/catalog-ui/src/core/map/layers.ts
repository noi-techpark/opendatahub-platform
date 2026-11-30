import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { validBbox } from '../geo.ts'
import { liveFeed, pollInterval, protobufFeed } from '../live.ts'
import { humanize, labelIn, localized } from '../text.ts'
import { splitEntries, type EntryTitles } from './entries.ts'
import { layerColor, layerInitial } from './layer-colors.ts'
import type {
  Dataset,
  DatasetSummary,
  Distribution,
  DistributionSummary,
  Language,
  Nature,
  Preview,
  StandardName,
} from '../types.ts'

/** What a layer carries back in every event and slot: where its records come from. */
export interface LayerMeta {
  datasetId: string
  distributionId?: string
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
  distributions?: Distribution[]
  /** Each becomes one tiles layer of the dataset's merged preview, its distributions the children. */
  datasets?: Array<Dataset | DatasetSummary>
}

export interface MapLayersOptions {
  lang: Language
  /** What the legend calls the entries of a preview that is drawn as several layers. */
  entryTitles: EntryTitles
  /** Adds the parameters a page wants to the tile URL (`operationmode`, `jsonselector`), which the catalog's stays as it is. */
  previewUrl?: (preview: Preview, layerId: string) => string
}

/** The vehicle feeds a browser can read: GTFS-RT VehiclePosition as JSON or protobuf, SIRI vehicle monitoring as XML. */
export function liveKindOf(
  distribution: Pick<
    Distribution,
    'standard' | 'mediaType' | 'nature' | 'accessURL'
  >,
): { url: string; kind: LiveKind } | undefined {
  const feed = liveFeed(distribution)
  if (feed?.format === 'xml') return { url: feed.url, kind: 'siri-vm-xml' }
  if (distribution.standard.entity !== 'VehiclePosition') return undefined
  if (feed) return { url: feed.url, kind: 'gtfs-rt-json' }
  const bytes = protobufFeed(distribution)
  return bytes ? { url: bytes.url, kind: 'gtfs-rt-protobuf' } : undefined
}

/** The distribution ids a dataset's merged tile URL draws, from its `keys` parameter. */
export function previewKeys(tiles: string): string[] {
  const found = /[?&]keys=([^&]*)/.exec(tiles)
  if (!found) return []
  return decodeURIComponent(found[1]!)
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
}

function tilesSource(
  preview: Preview,
  layerId: string,
  bbox: number[] | undefined,
  options: MapLayersOptions,
) {
  return {
    type: 'tiles' as const,
    url: options.previewUrl?.(preview, layerId) ?? preview.tiles,
    layers: preview.layers,
    minzoom: preview.minzoom,
    maxzoom: preview.maxzoom,
    ...(validBbox(bbox) ? { bounds: bbox } : {}),
    serverClustering: true,
  }
}

function datasetLayer(
  dataset: Dataset | DatasetSummary,
  options: MapLayersOptions,
): MapLayerSpec | undefined {
  const { preview } = dataset
  if (!preview) return undefined
  const summaries =
    'distributions' in dataset ? (dataset.distributions ?? []) : []
  const children = previewKeys(preview.tiles).map((key): MapLayerSpec => {
    const known = summaries.find((item) => item.id === key)
    const meta: LayerMeta = {
      datasetId: dataset.id,
      distributionId: key,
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
    id: dataset.id,
    title: localized(dataset.detail, options.lang).title,
    kind: dataset.id,
    ...(children.length > 0 ? { children } : {}),
    source: tilesSource(preview, dataset.id, dataset.bbox, options),
    meta: { datasetId: dataset.id } satisfies LayerMeta,
  }
}

/** What a distribution has to say for its feed to be drawn: the summary of a dataset's list says all of it. */
export type LiveSubject = Pick<
  Distribution,
  'id' | 'datasetId' | 'standard' | 'mediaType' | 'nature' | 'accessURL'
>

/**
 * The live layer of a vehicle feed a browser can read and the feed to poll for it, or nothing for
 * any other distribution. The layer starts without positions; the page that polls fills it.
 */
export function liveLayer(
  distribution: LiveSubject,
  title: string,
): { layer: MapLayerSpec; live: LiveFeedSpec } | undefined {
  const feed = liveKindOf(distribution)
  if (!feed) return undefined
  const meta: LayerMeta = {
    datasetId: distribution.datasetId,
    distributionId: distribution.id,
    standard: distribution.standard.name,
    nature: distribution.nature,
  }
  return {
    layer: {
      id: distribution.id,
      title,
      kind: distribution.id,
      source: { type: 'live', features: [] },
      meta,
    },
    live: {
      layerId: distribution.id,
      url: feed.url,
      kind: feed.kind,
      intervalMs: pollInterval,
    },
  }
}

/** The realtime distributions of a list whose feed a browser can read and that are not retired. */
export function liveCandidates<
  T extends LiveSubject & Pick<DistributionSummary, 'lifecycle'>,
>(distributions: T[]): T[] {
  return distributions.filter(
    (item) => item.lifecycle !== 'retired' && liveKindOf(item) !== undefined,
  )
}

function distributionLayer(
  distribution: Distribution,
  options: MapLayersOptions,
): { layer: MapLayerSpec; live?: LiveFeedSpec } | undefined {
  const title = localized(distribution.detail, options.lang).title
  const { preview, bbox } = distribution.enhancement
  if (preview) {
    const meta: LayerMeta = {
      datasetId: distribution.datasetId,
      distributionId: distribution.id,
      standard: distribution.standard.name,
      nature: distribution.nature,
    }
    return {
      layer: {
        id: distribution.id,
        title,
        kind: distribution.id,
        source: tilesSource(preview, distribution.id, bbox, options),
        meta,
      },
    }
  }
  return liveLayer(distribution, title)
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
 * them. A static distribution with tiles is a tiles layer, a dataset's merged preview one tiles
 * layer with the distributions as children, a vehicle feed a live layer, and anything else
 * nothing. A tiles layer whose preview has routes or stops is several layers, one for each
 * (`splitEntries`), with their ids in `members`. Layer ids are distribution ids and dataset ids,
 * with an entry's key after a `/`, so a selection is `<layer id>:<record id>`; a later layer with
 * a taken id is dropped.
 */
export function distributionLayers(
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
  for (const dataset of input.datasets ?? []) {
    const layer = datasetLayer(dataset, options)
    if (layer?.children?.some((child) => taken.has(child.id))) continue
    add(layer)
    layer?.children?.forEach((child) => taken.add(child.id))
  }
  for (const distribution of input.distributions ?? []) {
    const made = distributionLayer(distribution, options)
    if (made && add(made.layer) && made.live) live.push(made.live)
  }
  return { layers: colored(layers), live, members }
}
