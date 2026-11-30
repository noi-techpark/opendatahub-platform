import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import {
  liveLayer,
  paintEntries,
  splitEntries,
  type BBox,
  type EntryTitles,
  type LiveFeedSpec,
  type LiveSubject,
  type Preview,
} from '@opendatahub/catalog-ui'

export interface PreviewLayerSource {
  id: string
  title: string
  preview: Preview
  bbox?: BBox
}

/** What a layer hands back in every event and slot: where its record's page is, and the distribution it belongs to. */
export interface PreviewLayerMeta {
  href: string
  sourceTitle: string
}

/**
 * The tiles of a distribution, or of the dataset's own map, as the layers the server clusters: its
 * routes and its stops apart where the preview has them (`splitEntries`), each in its own colour
 * from the place `index` of the map's colours.
 */
export function tileLayers(
  source: PreviewLayerSource,
  index: number,
  href: string,
  titles: EntryTitles,
): MapLayerSpec[] {
  const { preview } = source
  const layer: MapLayerSpec = {
    id: source.id,
    title: source.title,
    meta: { href, sourceTitle: source.title } satisfies PreviewLayerMeta,
    source: {
      type: 'tiles',
      url: preview.tiles,
      layers: preview.layers,
      minzoom: preview.minzoom,
      maxzoom: preview.maxzoom,
      ...(source.bbox ? { bounds: source.bbox } : {}),
      serverClustering: true,
    },
  }
  return paintEntries(splitEntries(layer, titles), layer, index)
}

/**
 * The positions of a vehicle feed as a layer that draws each vehicle as a callout labelled with
 * its own name, with the feed to poll for it; nothing for a distribution a browser cannot read.
 */
export function liveSpec(
  subject: LiveSubject,
  title: string,
  look: { color: string; initial?: string },
  href: string,
): { spec: MapLayerSpec; feed: LiveFeedSpec } | undefined {
  const made = liveLayer(subject, title)
  if (!made) return undefined
  return {
    spec: {
      ...made.layer,
      color: look.color,
      initial: look.initial,
      meta: {
        ...(made.layer.meta as object),
        href,
        sourceTitle: title,
      } satisfies PreviewLayerMeta,
      source: { type: 'live', marker: 'callout', features: [] },
    },
    feed: made.live,
  }
}

/** The lowest and the deepest zoom the tiles of the layers cover; none when the layers have no tiles. */
export function tileZooms(layers: MapLayerSpec[]) {
  const zooms = layers.flatMap((layer) =>
    layer.source?.type === 'tiles' ? [layer.source] : [],
  )
  return {
    lowest:
      zooms.length > 0
        ? Math.min(...zooms.map((tiles) => tiles.minzoom ?? 0))
        : 0,
    deepest: Math.max(...zooms.map((tiles) => tiles.maxzoom ?? 0), 12),
  }
}
