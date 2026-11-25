import { datasetsUrl } from '@odh/widgets/core'

export interface MapDataset {
  id: string
  title: string
}

/** The catalogue's geographic datasets for the map's dataset picker; a dataset without a tile preview cannot be drawn and is left out. */
export function parseMapDatasets(body: unknown, lang: string): MapDataset[] {
  const items = (body as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return []
  return items.flatMap((item): MapDataset[] => {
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

export async function loadMapDatasets(
  catalogApiUrl: string,
  lang: string,
  category = '',
  get: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<MapDataset[]> {
  const base = `${catalogApiUrl.replace(/\/$/, '')}/v1`
  const response = await get(datasetsUrl(base, category, lang as 'en'))
  if (!response.ok)
    throw new Error(`The catalogue answered ${response.status}.`)
  return parseMapDatasets(await response.json(), lang)
}
