import { localized } from './text.ts'
import type {
  Distribution,
  DistributionSummary,
  Language,
  Nature,
  Preview,
} from './types.ts'
import { validBbox, type BBox } from './geo.ts'

/** One distribution's map: its vector tiles and the extent they cover. */
export interface PreviewLayer {
  id: string
  title: string
  nature: Nature
  preview: Preview
  bbox: BBox | undefined
}

/**
 * The distributions of a dataset that can have tiles: the dataset's own map merges the geometry of
 * the live, non-realtime ones, so those are the ones to read for a map of each.
 */
export function previewCandidates<
  T extends Pick<DistributionSummary, 'nature' | 'lifecycle'>,
>(distributions: T[]) {
  return distributions.filter(
    (item) => item.nature !== 'realtime' && item.lifecycle !== 'retired',
  )
}

/** The distributions that carry tiles, as map layers in the order given. */
export function previewLayers(
  distributions: Distribution[],
  lang: Language,
): PreviewLayer[] {
  return distributions.flatMap((item) => {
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
