import type {
  DatasetSummary,
  DistributionSummary,
  Language,
  Nature,
} from './types.ts'
import { labelIn } from './text.ts'

// Inventories (static) come before their latest values (realtime); archives close the list.
const natureRank: Record<Nature, number> = {
  static: 0,
  realtime: 1,
  archive: 2,
}

export function sortDistributions(
  items: DistributionSummary[],
  lang: Language,
): DistributionSummary[] {
  return [...items].sort(
    (a, b) =>
      natureRank[a.nature] - natureRank[b.nature] ||
      (labelIn(a.title, lang) ?? a.id).localeCompare(
        labelIn(b.title, lang) ?? b.id,
      ) ||
      a.id.localeCompare(b.id),
  )
}

/** The mockup's "Real-time" meant a time series distribution, so it is not taken from `nature`. */
export function hasTimeSeries(dataset: Pick<DatasetSummary, 'standards'>) {
  return dataset.standards.includes('opendatahub-timeseries')
}

/**
 * What a dataset's distributions say about access: all, some or none of them are closed. A dataset
 * without a live distribution says nothing.
 */
export function accessOf(
  distributions: Pick<DistributionSummary, 'closed' | 'lifecycle'>[],
): 'open' | 'partly-closed' | 'closed' | undefined {
  const live = distributions.filter((item) => item.lifecycle !== 'retired')
  if (live.length === 0) return undefined
  const closed = live.filter((item) => item.closed).length
  if (closed === 0) return 'open'
  return closed === live.length ? 'closed' : 'partly-closed'
}

/** "Archived" is the retired lifecycle; the `archive` nature is a separate kind of data. */
export function isArchived(
  distribution: Pick<DistributionSummary, 'lifecycle'>,
) {
  return distribution.lifecycle === 'retired'
}

/** The kind of file or stream a media type names, for a table cell: `application/x-protobuf` is PROTOBUF. */
export function mediaLabel(mediaType: string) {
  const subtype = mediaType.split(';')[0]!.split('/')[1] ?? mediaType
  return subtype.replace(/^x-/, '').replace(/\+.*$/, '').toUpperCase()
}
