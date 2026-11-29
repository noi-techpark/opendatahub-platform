import type { Distribution } from '../api/types.ts'

type Target = Pick<
  Distribution,
  'id' | 'datasetId' | 'accessURL' | 'standard' | 'nature'
>

export const toolPlaceholders =
  /\{(distributionId|datasetId|accessURL|accessPath)\}/g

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
export function toolUrl(template: string, distribution: Target) {
  const encoded: Record<string, string> = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    accessURL: distribution.accessURL,
  }
  return template.replace(toolPlaceholders, (_, key: string) =>
    key === 'accessPath'
      ? accessPath(distribution.accessURL)
      : encodeURIComponent(encoded[key] ?? ''),
  )
}

export const recordPlaceholders = /\{(distributionId|datasetId|recordId)\}/g

// ADR 0025: every placeholder is URL-encoded; recordId is the id in the feature data.
export function recordToolUrl(
  template: string,
  distribution: Pick<Distribution, 'id' | 'datasetId'>,
  recordId: string,
) {
  const encoded: Record<string, string> = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    recordId,
  }
  return template.replace(recordPlaceholders, (_, key: string) =>
    encodeURIComponent(encoded[key] ?? ''),
  )
}

export const areaPlaceholders = /\{(distributionId|datasetId|bbox|shape)\}/g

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
  distribution: Pick<Distribution, 'id' | 'datasetId'>,
  bbox: [number, number, number, number],
) {
  const encoded: Record<string, string> = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    bbox: bbox.join(','),
    shape: rectangleWkt(bbox),
  }
  return template.replace(areaPlaceholders, (_, key: string) =>
    encodeURIComponent(encoded[key] ?? ''),
  )
}
