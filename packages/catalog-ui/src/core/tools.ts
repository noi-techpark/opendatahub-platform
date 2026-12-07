import type { Dataset, Tool } from './types.ts'
import { httpUrl } from './url.ts'

type Target = Pick<
  Dataset,
  'id' | 'collectionId' | 'accessURL' | 'standard' | 'nature'
>

/**
 * An empty or absent list in `appliesTo` matches any value. Entities are compared exactly, so a
 * dataset without `standard.entity` fails a non-empty `entities` (catalog ADR 0043).
 */
export function toolApplies(
  tool: Pick<Tool, 'appliesTo'>,
  dataset: Pick<Dataset, 'standard' | 'nature'>,
) {
  const { standards, natures, entities = [] } = tool.appliesTo
  const { name, entity } = dataset.standard
  const standardMatches = !standards.length || standards.includes(name)
  const natureMatches = !natures.length || natures.includes(dataset.nature)
  const entityMatches =
    !entities.length || (entity !== undefined && entities.includes(entity))
  return standardMatches && natureMatches && entityMatches
}

const placeholders = /\{(datasetId|collectionId|accessURL|accessPath)\}/g

/** The path and query of `accessURL` without the leading slash, for tools that mirror an API's routes. */
export function accessPath(accessURL: string) {
  try {
    const url = new URL(accessURL)
    return `${url.pathname}${url.search}`.replace(/^\//, '')
  } catch {
    return ''
  }
}

/** Every placeholder is URL-encoded except `accessPath`, which is a path by design. */
export function toolUrl(template: string, dataset: Target) {
  const encoded: Record<string, string> = {
    datasetId: dataset.id,
    collectionId: dataset.collectionId,
    accessURL: dataset.accessURL,
  }
  return template.replace(placeholders, (_, key: string) =>
    key === 'accessPath'
      ? accessPath(dataset.accessURL)
      : encodeURIComponent(encoded[key] ?? ''),
  )
}

/** The tools that apply to a dataset, with their links; a tool whose link is not http(s) is left out. */
export function toolsFor(tools: Tool[], dataset: Target) {
  return tools
    .filter((tool) => toolApplies(tool, dataset))
    .flatMap((tool) => {
      const href = httpUrl(toolUrl(tool.urlTemplate, dataset))
      return href ? [{ tool, href }] : []
    })
}
