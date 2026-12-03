import type {
  CollectionSummary,
  FacetValue,
  Facets,
  SearchRequest,
} from '../../src/api/types.ts'

type Key = keyof Facets
const listKeys = [
  'category',
  'tag',
  'license',
  'owner',
  'standard',
  'mediaType',
  'nature',
  'lifecycle',
  'timeseries',
  'access',
] as const

type Row = CollectionSummary & {
  mediaTypes: string[]
  timeseries: string[]
}

function valuesOf(row: Row, key: Key): string[] {
  switch (key) {
    case 'category':
      return row.categories
    case 'tag':
      return row.tags
    case 'license':
      return row.licenses
    case 'owner':
      return row.owners.map((owner) => owner.id ?? owner.name ?? '')
    case 'standard':
      return row.standards
    case 'mediaType':
      return row.mediaTypes
    case 'nature':
      return row.natures
    case 'lifecycle':
      return row.lifecycle ? [row.lifecycle] : []
    case 'geospatial':
      return [String(row.bbox !== undefined)]
    case 'timeseries':
      return row.timeseries
    case 'access':
      return row.access ? [row.access] : []
  }
}

// The box around the positions of a WKT POLYGON or MULTIPOLYGON.
function areaBox(wkt: string) {
  const points = [...wkt.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
  ])
  return [
    Math.min(...points.map((point) => point[0]!)),
    Math.min(...points.map((point) => point[1]!)),
    Math.max(...points.map((point) => point[0]!)),
    Math.max(...points.map((point) => point[1]!)),
  ]
}

function overlap(a: number[], b: number[]) {
  const west = Math.max(a[0]!, b[0]!)
  const south = Math.max(a[1]!, b[1]!)
  const east = Math.min(a[2]!, b[2]!)
  const north = Math.min(a[3]!, b[3]!)
  if (west >= east || south >= north) return 0
  const area = (box: number[]) => (box[2]! - box[0]!) * (box[3]! - box[1]!)
  return ((east - west) * (north - south)) / area(a)
}

function temporalOverlaps(row: Row, interval: string) {
  if (!row.temporal) return false
  const [from, to] = interval.split('/')
  const start = row.temporal.start ?? '0000'
  const end = row.temporal.end ?? '9999'
  if (from && from !== '..' && end < from) return false
  if (to && to !== '..' && start > `${to}T23:59:59Z`) return false
  return true
}

function matches(row: Row, request: SearchRequest, skip?: Key) {
  if (request.q) {
    const needle = request.q.toLowerCase()
    const haystack = [
      ...Object.values(row.detail).flatMap((text) => [
        text?.title,
        text?.description,
      ]),
      ...row.tags,
    ]
      .join(' ')
      .toLowerCase()
    if (!needle.split(/\s+/).every((word) => haystack.includes(word)))
      return false
  }
  for (const key of listKeys) {
    if (key === skip) continue
    const wanted = request[key] as string[] | undefined
    if (
      wanted?.length &&
      !valuesOf(row, key).some((value) => wanted.includes(value))
    )
      return false
  }
  if (skip !== 'geospatial' && request.geospatial !== undefined) {
    if (request.geospatial !== (row.bbox !== undefined)) return false
  }
  if (request.temporal && !temporalOverlaps(row, request.temporal)) return false
  if (request.shape) {
    if (!row.bbox) return false
    if (overlap(areaBox(request.shape), row.bbox) === 0) return false
  }
  return true
}

function countFacet(
  rows: Row[],
  request: SearchRequest,
  key: Key,
): FacetValue[] {
  const counts = new Map<string, number>()
  const labels = new Map<string, string>()
  for (const row of rows) {
    if (!matches(row, request, key)) continue
    for (const value of valuesOf(row, key))
      counts.set(value, (counts.get(value) ?? 0) + 1)
    if (key === 'owner')
      for (const owner of row.owners)
        labels.set(owner.id ?? owner.name ?? '', owner.name ?? '')
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([value, count]) => {
      const label = labels.get(value)
      return label === undefined ? { value, count } : { value, label, count }
    })
}

/** The rows the filters match, in the order `sort` asks for. */
export function searchRows(rows: Row[], request: SearchRequest): Row[] {
  let found = rows.filter((row) => matches(row, request))
  if (request.shape) {
    const shapeBox = areaBox(request.shape)
    found = found
      .map((row) => ({
        ...row,
        shapeCoverage: Number(overlap(shapeBox, row.bbox!).toFixed(2)),
      }))
      .sort(
        (a, b) => b.shapeCoverage - a.shapeCoverage || a.id.localeCompare(b.id),
      )
  }
  if (request.sort === 'modified') {
    found = [...found].sort(
      (a, b) =>
        (b.modified ?? '').localeCompare(a.modified ?? '') ||
        a.id.localeCompare(b.id),
    )
  } else if (request.sort === 'title') {
    const lang = request.lang ?? 'en'
    const title = (row: Row) =>
      (row.detail[lang]?.title ?? row.detail.en.title).toLowerCase()
    found = [...found].sort(
      (a, b) => title(a).localeCompare(title(b)) || a.id.localeCompare(b.id),
    )
  }
  return found
}

/** What a list row shows of a stored row. */
export function summaryOf(row: Row): CollectionSummary {
  const summary: CollectionSummary & Partial<Row> = { ...row }
  delete summary.mediaTypes
  delete summary.timeseries
  return summary as CollectionSummary
}

/** The counts of `GET /v1/collections/facets`: each facet over the rows every other filter matches. */
export function facetsOf(rows: Row[], request: SearchRequest): Facets {
  return Object.fromEntries(
    [...listKeys, 'geospatial' as const].map((key) => [
      key,
      countFacet(rows, request, key),
    ]),
  ) as unknown as Facets
}

export type SearchRow = Row
