import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import type { BBox, Preview } from '@opendatahub/catalog-ui'

export interface PreviewLayerSource {
  id: string
  title: string
  preview: Preview
  bbox?: BBox
}

/** What a layer hands back in every event and slot: where its record's page is. */
export interface PreviewLayerMeta {
  href: string
}

/** The tiles of a distribution, or of the dataset's own map, as a layer the server clusters. */
export function previewLayer(
  source: PreviewLayerSource,
  look: { color: string; initial?: string },
  href: string,
): MapLayerSpec {
  const { preview } = source
  return {
    id: source.id,
    title: source.title,
    color: look.color,
    initial: look.initial,
    meta: { href } satisfies PreviewLayerMeta,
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
}

/** The lowest and the deepest zoom the tiles of the layers cover. */
export function tileZooms(layers: MapLayerSpec[]) {
  const zooms = layers.flatMap((layer) =>
    layer.source?.type === 'tiles' ? [layer.source] : [],
  )
  return {
    lowest: Math.min(...zooms.map((tiles) => tiles.minzoom ?? 0)),
    deepest: Math.max(...zooms.map((tiles) => tiles.maxzoom ?? 0), 12),
  }
}
