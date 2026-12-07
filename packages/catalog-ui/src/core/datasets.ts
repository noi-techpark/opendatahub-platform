import type { DatasetSummary, Language, Nature } from './types.ts'
import { labelIn } from './text.ts'

// Inventories (static) come before their latest values (realtime); archives close the list.
const natureRank: Record<Nature, number> = {
  static: 0,
  realtime: 1,
  archive: 2,
}

export function sortDatasets(
  items: DatasetSummary[],
  lang: Language,
): DatasetSummary[] {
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
export function isArchived(dataset: Pick<DatasetSummary, 'lifecycle'>) {
  return dataset.lifecycle === 'retired'
}

/** The kind of file or stream a media type names, for a table cell: `application/x-protobuf` is PROTOBUF. */
export function mediaLabel(mediaType: string) {
  const subtype = mediaType.split(';')[0]!.split('/')[1] ?? mediaType
  return subtype.replace(/^x-/, '').replace(/\+.*$/, '').toUpperCase()
}

/** The datasets still served that ask for a request: the ones a collection's access level is made of. */
export function closedDatasets<
  T extends Pick<DatasetSummary, 'closed' | 'lifecycle'>,
>(datasets: T[]): T[] {
  return datasets.filter((item) => item.closed && !isArchived(item))
}
