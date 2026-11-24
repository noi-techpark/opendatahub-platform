import type { Distribution, Tool } from './types.ts'

type Target = Pick<
  Distribution,
  'id' | 'datasetId' | 'accessURL' | 'standard' | 'nature'
>

/** An empty list in `appliesTo` matches any value. */
export function toolApplies(
  tool: Pick<Tool, 'appliesTo'>,
  distribution: Pick<Distribution, 'standard' | 'nature'>,
) {
  const { standards, natures } = tool.appliesTo
  const standardMatches =
    !standards.length || standards.includes(distribution.standard.name)
  const natureMatches = !natures.length || natures.includes(distribution.nature)
  return standardMatches && natureMatches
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

export function toolsFor(tools: Tool[], distribution: Target) {
  return tools
    .filter((tool) => toolApplies(tool, distribution))
    .map((tool) => ({ tool, href: toolUrl(tool.urlTemplate, distribution) }))
}
