import type { DistributionSummary, Language, Nature } from './types.ts'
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

/** The distributions still served that ask for a request: the ones a dataset's access level is made of. */
export function closedDistributions<
  T extends Pick<DistributionSummary, 'closed' | 'lifecycle'>,
>(distributions: T[]): T[] {
  return distributions.filter((item) => item.closed && !isArchived(item))
}
