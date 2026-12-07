import { localized } from './text.ts'
import type {
  Dataset,
  DatasetSummary,
  Language,
  Nature,
  Preview,
} from './types.ts'
import { validBbox, type BBox } from './geo.ts'

/** One dataset's map: its vector tiles and the extent they cover. */
export interface PreviewLayer {
  id: string
  title: string
  nature: Nature
  preview: Preview
  bbox: BBox | undefined
}

/**
 * The datasets of a collection that can have tiles: the collection's own map merges the geometry of
 * the live, non-realtime ones, so those are the ones to read for a map of each.
 */
export function previewCandidates<
  T extends Pick<DatasetSummary, 'nature' | 'lifecycle'>,
>(datasets: T[]) {
  return datasets.filter(
    (item) => item.nature !== 'realtime' && item.lifecycle !== 'retired',
  )
}

/** The datasets that carry tiles, as map layers in the order given. */
export function previewLayers(
  datasets: Dataset[],
  lang: Language,
): PreviewLayer[] {
  return datasets.flatMap((item) => {
    const preview = item.enhancement.preview
    if (!preview) return []
    const { bbox } = item.enhancement
    return [
      {
        id: item.id,
        title: localized(item.detail, lang).title,
        nature: item.nature,
        preview,
        bbox: validBbox(bbox) ? bbox : undefined,
      },
    ]
  })
}
