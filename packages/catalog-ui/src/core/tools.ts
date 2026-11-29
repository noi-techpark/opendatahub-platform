import type { Distribution, Tool } from './types.ts'
import { httpUrl } from './url.ts'

type Target = Pick<
  Distribution,
  'id' | 'datasetId' | 'accessURL' | 'standard' | 'nature'
>

/**
 * An empty or absent list in `appliesTo` matches any value. Entities are compared exactly, so a
 * distribution without `standard.entity` fails a non-empty `entities` (catalog ADR 0043).
 */
export function toolApplies(
  tool: Pick<Tool, 'appliesTo'>,
  distribution: Pick<Distribution, 'standard' | 'nature'>,
) {
  const { standards, natures, entities = [] } = tool.appliesTo
  const { name, entity } = distribution.standard
  const standardMatches = !standards.length || standards.includes(name)
  const natureMatches = !natures.length || natures.includes(distribution.nature)
  const entityMatches =
    !entities.length || (entity !== undefined && entities.includes(entity))
  return standardMatches && natureMatches && entityMatches
}

const placeholders = /\{(distributionId|datasetId|accessURL|accessPath)\}/g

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
export function toolUrl(template: string, distribution: Target) {
  const encoded: Record<string, string> = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    accessURL: distribution.accessURL,
  }
  return template.replace(placeholders, (_, key: string) =>
    key === 'accessPath'
      ? accessPath(distribution.accessURL)
      : encodeURIComponent(encoded[key] ?? ''),
  )
}

/** The tools that apply to a distribution, with their links; a tool whose link is not http(s) is left out. */
export function toolsFor(tools: Tool[], distribution: Target) {
  return tools
    .filter((tool) => toolApplies(tool, distribution))
    .flatMap((tool) => {
      const href = httpUrl(toolUrl(tool.urlTemplate, distribution))
      return href ? [{ tool, href }] : []
    })
}
