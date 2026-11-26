interface PageFields {
  pagenumber: number
  totalPages: number
}

/** The page number to ask for after this one, or undefined on the last page. */
export function nextPageNumber(page: PageFields): number | undefined {
  return page.pagenumber < page.totalPages ? page.pagenumber + 1 : undefined
}

/** Every item of a list, read page by page at the largest page size. */
export async function readAllPages<T>(
  read: (pagenumber: number) => Promise<PageFields & { items: T[] }>,
): Promise<T[]> {
  const items: T[] = []
  let next: number | undefined = 1
  while (next) {
    const page = await read(next)
    items.push(...page.items)
    next = nextPageNumber(page)
  }
  return items
}

/** The page sizes a person can choose on a full list page. */
export const pageSizes = [20, 50, 100] as const

/** The 1-based positions of the first and last item on a page of `total` items, or undefined when the page holds none. */
export function pageRange(page: number, size: number, total: number) {
  const from = (page - 1) * size + 1
  if (total < from) return undefined
  return { from, to: Math.min(page * size, total) }
}

/** The last page a list of `total` items has; an empty list still has page 1. */
export function lastPage(total: number, size: number) {
  return Math.max(1, Math.ceil(total / size))
}

/** The pages of a list held in memory. */
export function slicePage<T>(items: readonly T[], page: number, size: number) {
  return items.slice((page - 1) * size, page * size)
}

/** An empty page of a list that is not empty: the page asked for lies past the last one. */
export function isPastTheEnd(
  page: { items: unknown[]; total: number } | undefined,
) {
  return page !== undefined && page.items.length === 0 && page.total > 0
}
