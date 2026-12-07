export interface MapCollection {
  id: string
  title: string
}

/** The catalogue's geographic collections for the map's collection picker; a collection without a tile preview cannot be drawn and is left out. */
export function parseMapCollections(
  body: unknown,
  lang: string,
): MapCollection[] {
  const items = (body as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return []
  return items.flatMap((item): MapCollection[] => {
    if (typeof item !== 'object' || item === null) return []
    const { id, preview, detail } = item as Record<string, unknown>
    if (typeof id !== 'string' || !preview) return []
    const titles = (detail ?? {}) as Record<
      string,
      { title?: unknown } | undefined
    >
    const title = titles[lang]?.title ?? titles.en?.title
    return [{ id, title: typeof title === 'string' && title ? title : id }]
  })
}

/** One page of the geographic collections by title; the catalog's API pages by number and refuses a limit. */
export function collectionsUrl(
  base: string,
  category: string,
  lang: string,
  pagenumber = 1,
) {
  const params = new URLSearchParams({
    geospatial: 'true',
    pagenumber: String(pagenumber),
    pagesize: '50',
    sort: 'title',
    lang,
  })
  if (category) params.set('category', category)
  return `${base.replace(/\/$/, '')}/collections?${params}`
}

/** Pages read at most, as many as the map element's rail reads. */
export const maxPages = 4

export async function loadMapCollections(
  catalogApiUrl: string,
  lang: string,
  category = '',
  get: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<MapCollection[]> {
  const base = `${catalogApiUrl.replace(/\/$/, '')}/v1`
  const collections: MapCollection[] = []
  for (let page = 1; page <= maxPages; page++) {
    const response = await get(collectionsUrl(base, category, lang, page))
    if (!response.ok)
      throw new Error(`The catalogue answered ${response.status}.`)
    const body: unknown = await response.json()
    collections.push(...parseMapCollections(body, lang))
    const pages = (body as { totalPages?: unknown } | null)?.totalPages
    if (typeof pages !== 'number' || page >= pages) break
  }
  return collections
}
