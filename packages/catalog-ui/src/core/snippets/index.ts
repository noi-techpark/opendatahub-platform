import { httpUrl } from '../url.ts'
import type { PlanContext } from './plan-context.ts'
import {
  gbfsPlan,
  gtfsPlan,
  gtfsRtPlan,
  netexPlan,
  siriPlan,
} from './plan-files.ts'
import { contentPlan, timeseriesPlan } from './plan-records.ts'
import type { GetDataPlan, PlanLink } from './plan-text.ts'
import type {
  SnippetDistribution,
  SnippetService,
  Target,
  TokenMode,
} from './types.ts'

export {
  languageIds as snippetLanguageIds,
  languages as snippetLanguages,
  tokenEnv,
  type Language as SnippetLanguage,
  type SnippetCode,
  type SnippetDistribution,
  type SnippetService,
  type TokenMode,
} from './types.ts'
export { withParams, withoutParams } from './util.ts'
export {
  planTextIds,
  type FactLabel,
  type GetDataPlan,
  type PlanFact,
  type PlanLink,
  type PlanText,
  type PlanTextId,
  type Recipe,
} from './plan-text.ts'

const isClosed = (distribution: Pick<SnippetDistribution, 'providers'>) =>
  distribution.providers.some((provider) => provider.closed)

/** A closed distribution needs a token; otherwise the data service says whether its API takes one. */
export function tokenMode(
  distribution: Pick<SnippetDistribution, 'providers'>,
  service?: Pick<SnippetService, 'authentication'>,
): TokenMode {
  return isClosed(distribution)
    ? 'required'
    : (service?.authentication ?? 'none')
}

/** The links the data service carries, kept when they are web addresses. */
function linksOf(service?: SnippetService): PlanLink[] {
  const links: PlanLink[] = []
  const documentation = httpUrl(service?.documentation)
  if (documentation) links.push({ kind: 'documentation', href: documentation })
  const description = httpUrl(service?.endpointDescription)
  if (description) links.push({ kind: 'description', href: description })
  return links
}

function targetOf(
  distribution: SnippetDistribution,
  service?: SnippetService,
): Target {
  return {
    id: distribution.id,
    standard: distribution.standard,
    mediaType: distribution.mediaType,
    accessURL: distribution.accessURL,
    closed: isClosed(distribution),
    maxPageSize: service?.maxPageSize,
  }
}

/**
 * What the Get data tab shows for a distribution: the code that fetches it, in every language, with
 * the facts around it. The generator is chosen by the standard, never by the URL; every address in
 * the output comes from `accessURL` and every link from the data service.
 */
export function getDataPlan(
  distribution: SnippetDistribution,
  service?: SnippetService,
): GetDataPlan {
  const context: PlanContext = {
    d: targetOf(distribution, service),
    token: tokenMode(distribution, service),
    links: linksOf(service),
  }
  switch (distribution.standard.name) {
    case 'opendatahub-content':
      return contentPlan(context)
    case 'opendatahub-timeseries':
      return timeseriesPlan(context)
    case 'gtfs':
      return gtfsPlan(context)
    case 'gtfs-rt':
      return gtfsRtPlan(context)
    case 'siri':
      return siriPlan(context)
    case 'netex':
      return netexPlan(context)
    case 'gbfs':
      return gbfsPlan(context)
  }
}
