import type { Dataset } from '../api/types.ts'

type Target = Pick<
  Dataset,
  'id' | 'collectionId' | 'accessURL' | 'standard' | 'nature'
>

export const toolPlaceholders =
  /\{(datasetId|collectionId|accessURL|accessPath)\}/g

// The path and query of accessURL without the leading slash, for tools that mirror an API's
// routes under their own base URL.
export function accessPath(accessURL: string) {
  try {
    const url = new URL(accessURL)
    return `${url.pathname}${url.search}`.replace(/^\//, '')
  } catch {
    return ''
  }
}

// ADR 0016: every placeholder is URL-encoded except accessPath, which is a path by design.
export function toolUrl(template: string, dataset: Target) {
  const encoded: Record<string, string> = {
    datasetId: dataset.id,
    collectionId: dataset.collectionId,
    accessURL: dataset.accessURL,
  }
  return template.replace(toolPlaceholders, (_, key: string) =>
    key === 'accessPath'
      ? accessPath(dataset.accessURL)
      : encodeURIComponent(encoded[key] ?? ''),
  )
}

export const recordPlaceholders = /\{(datasetId|collectionId|recordId)\}/g

// ADR 0025: every placeholder is URL-encoded; recordId is the id in the feature data.
export function recordToolUrl(
  template: string,
  dataset: Pick<Dataset, 'id' | 'collectionId'>,
  recordId: string,
) {
  const encoded: Record<string, string> = {
    datasetId: dataset.id,
    collectionId: dataset.collectionId,
    recordId,
  }
  return template.replace(recordPlaceholders, (_, key: string) =>
    encodeURIComponent(encoded[key] ?? ''),
  )
}

export const areaPlaceholders = /\{(datasetId|collectionId|bbox|shape)\}/g

// ADR 0025 and 0034: bbox is west,south,east,north in decimal degrees and shape is the area as WKT,
// each encoded as one value. A rectangle stands in for the drawn area of the preview.
function rectangleWkt([west, south, east, north]: [
  number,
  number,
  number,
  number,
]) {
  const ring = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ]
  return `POLYGON ((${ring.map((point) => point.join(' ')).join(', ')}))`
}

export function areaToolUrl(
  template: string,
  dataset: Pick<Dataset, 'id' | 'collectionId'>,
  bbox: [number, number, number, number],
) {
  const encoded: Record<string, string> = {
    datasetId: dataset.id,
    collectionId: dataset.collectionId,
    bbox: bbox.join(','),
    shape: rectangleWkt(bbox),
  }
  return template.replace(areaPlaceholders, (_, key: string) =>
    encodeURIComponent(encoded[key] ?? ''),
  )
}
