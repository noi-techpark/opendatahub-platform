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
