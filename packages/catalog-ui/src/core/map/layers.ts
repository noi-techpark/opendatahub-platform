import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { validBbox } from '../geo.ts'
import { liveFeed, pollInterval } from '../live.ts'
import { humanize, labelIn, localized } from '../text.ts'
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

export type LiveKind = 'gtfs-rt-json' | 'siri-vm-xml'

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
}

export interface MapLayersInput {
  /** Each becomes a tiles layer, or a live layer when it is a vehicle feed a browser can read. */
  distributions?: Distribution[]
  /** Each becomes one tiles layer of the dataset's merged preview, its distributions the children. */
  datasets?: Array<Dataset | DatasetSummary>
}

export interface MapLayersOptions {
  lang: Language
  /** Adds the parameters a page wants to the tile URL (`operationmode`, `jsonselector`), which the catalog's stays as it is. */
  previewUrl?: (preview: Preview, layerId: string) => string
}

const colorTokens = [
  'map-kind-1',
  'map-kind-2',
  'map-kind-3',
  'map-kind-4',
  'map-kind-5',
  'map-kind-6',
  'map-kind-7',
  'map-kind-8',
]

/** The colour token of the n-th layer of a map; the ninth follows the first again. */
export const layerColor = (index: number) =>
  colorTokens[index % colorTokens.length]!

/** A letter for the layers after the last colour, the second cue that tells them from the first ones. */
export function layerInitial(index: number) {
  if (index < colorTokens.length) return undefined
  const round = Math.floor(index / colorTokens.length) - 1
  return String.fromCharCode(65 + (round % 26))
}

/** The vehicle feeds a browser can read: GTFS-RT VehiclePosition as JSON, SIRI vehicle monitoring as XML. */
export function liveKindOf(
  distribution: Pick<
    Distribution,
    'standard' | 'mediaType' | 'nature' | 'accessURL'
  >,
): { url: string; kind: LiveKind } | undefined {
  const feed = liveFeed(distribution)
  if (!feed) return undefined
  if (feed.format === 'xml') return { url: feed.url, kind: 'siri-vm-xml' }
  if (distribution.standard.entity !== 'VehiclePosition') return undefined
  return { url: feed.url, kind: 'gtfs-rt-json' }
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
 * nothing. Layer ids are distribution ids and dataset ids, so a selection is
 * `<distribution id>:<record id>`; a later layer with a taken id is dropped.
 */
export function distributionLayers(
  input: MapLayersInput,
  options: MapLayersOptions,
): MapLayers {
  const layers: MapLayerSpec[] = []
  const live: LiveFeedSpec[] = []
  const taken = new Set<string>()
  const add = (layer: MapLayerSpec | undefined) => {
    if (!layer || taken.has(layer.id)) return false
    taken.add(layer.id)
    layers.push(layer)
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
  return { layers: colored(layers), live }
}
