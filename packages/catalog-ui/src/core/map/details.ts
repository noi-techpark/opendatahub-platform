import { formatDateTime } from '../format.ts'
import { toolApplies } from '../tools.ts'
import { humanize } from '../text.ts'
import { httpUrl } from '../url.ts'
import type { Distribution, Language, Tool } from '../types.ts'

export interface FeatureRow {
  key: string
  label: string
  value: string
}

// What a tile feature carries for the map itself, not for the person reading its details.
const internal = new Set([
  'title',
  'name',
  'Shortname',
  'kind',
  'data',
  'cluster',
  'count',
  'members',
  'counts',
  'key',
  'geom_type',
])

/** The attributes of a live feature that hold a moment, and how its feed writes it: GTFS-RT in unix seconds, SIRI as text. */
const moments: Record<string, 'seconds' | 'text'> = {
  timestamp: 'seconds',
  recorded_at: 'text',
}

function formatted(key: string, text: string, lang: Language) {
  const kind = moments[key]
  if (kind === 'text') return formatDateTime(text, lang)
  const seconds = Number(text)
  if (kind !== 'seconds' || !Number.isFinite(seconds)) return text
  return formatDateTime(new Date(seconds * 1000).toISOString(), lang)
}

/** The record attributes of a map feature, as labelled rows: scalars only, empty values left out, moments written as dates. */
export function featureRows(
  properties: Record<string, unknown> | undefined,
  lang: Language = 'en',
): FeatureRow[] {
  return Object.entries(properties ?? {}).flatMap(([key, value]) => {
    if (internal.has(key)) return []
    if (!['string', 'number', 'boolean'].includes(typeof value)) return []
    const text = String(value).trim()
    if (text === '') return []
    return [
      {
        key,
        label: humanize(key.replaceAll('_', ' ')),
        value: formatted(key, text, lang),
      },
    ]
  })
}

type Target = Pick<
  Distribution,
  'id' | 'datasetId' | 'standard' | 'nature' | 'accessURL'
>

export type ActionKind = 'tool' | 'api' | 'catalog' | 'dataset' | 'area'

/** One link of a feature's or a cluster's details, in the order they are shown. */
export interface DetailAction {
  kind: ActionKind
  /** The tool's id for `tool` and `area`. */
  toolId?: string
  label: string
  /** The tool's longer text, shown as the tooltip. */
  description?: string
  icon?: string
  href: string
}

export interface ActionLabels {
  api: string
  catalog: string
  dataset: string
  /** "Open these {count} places in {tool}". */
  area: (count: number, tool: string) => string
}

export interface ActionContext {
  tools: Tool[]
  /** The tools the page allows, by id; every tool when absent. */
  allow?: string[]
  lang: Language
  labels: ActionLabels
  /** The origin of the catalog's site, for the links to its pages; none without it. */
  catalogSite?: string
}

const placeholders = /\{(distributionId|datasetId|recordId|bbox|shape)\}/g

function fill(template: string, values: Record<string, string>) {
  return template.replace(placeholders, (_, key: string) =>
    encodeURIComponent(values[key] ?? ''),
  )
}

function allowed(tool: Tool, allow: string[] | undefined) {
  return !allow || allow.includes(tool.id)
}

function toolText(tool: Tool, lang: Language) {
  const chosen = tool.detail[lang] ?? tool.detail.en
  return { label: chosen.title, description: chosen.description }
}

const catalogUrl = (site: string, path: string) =>
  `${site.replace(/\/$/, '')}${path}`

/** The catalog's page of a distribution on `site`, or undefined when the site is not an http(s) address. */
export function distributionPageUrl(site: string, id: string) {
  return httpUrl(catalogUrl(site, `/distributions/${encodeURIComponent(id)}`))
}

/**
 * What a person can do with one record: open it in each tool that has a record address and
 * applies to the distribution, then in the API when the record says where it is, then in the
 * catalog's own pages.
 */
export function recordActions(
  distribution: Target,
  recordId: string,
  context: ActionContext,
  href?: string,
): DetailAction[] {
  const values = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    recordId,
  }
  const tools = context.tools.flatMap((tool): DetailAction[] => {
    if (!tool.recordUrlTemplate || !allowed(tool, context.allow)) return []
    if (!toolApplies(tool, distribution)) return []
    const link = httpUrl(fill(tool.recordUrlTemplate, values))
    if (!link) return []
    return [
      {
        kind: 'tool',
        toolId: tool.id,
        ...toolText(tool, context.lang),
        icon: tool.icon,
        href: link,
      },
    ]
  })
  const api = httpUrl(href)
  const catalog = (
    kind: 'catalog' | 'dataset',
    label: string,
    path: string,
  ) => {
    const link = context.catalogSite
      ? httpUrl(catalogUrl(context.catalogSite, path))
      : undefined
    return link ? [{ kind, label, href: link }] : []
  }
  return [
    ...tools,
    ...(api
      ? [{ kind: 'api' as const, label: context.labels.api, href: api }]
      : []),
    ...catalog(
      'catalog',
      context.labels.catalog,
      `/distributions/${encodeURIComponent(distribution.id)}`,
    ),
    ...catalog(
      'dataset',
      context.labels.dataset,
      `/datasets/${encodeURIComponent(distribution.datasetId)}`,
    ),
  ]
}

export interface AreaOfCluster {
  /** West, south, east, north in decimal degrees. */
  bbox: [number, number, number, number]
  /** The area as WKT within the limits of ADR 0033; a template that asks for it is left out without. */
  shape?: string
}

const decimal = (value: number) => value.toFixed(6)

/**
 * "Open these places in a tool" for an area of one distribution: one link per tool that has an
 * area address and applies. `{bbox}` is `west,south,east,north`, `{shape}` the WKT of the area.
 */
export function areaActions(
  distribution: Target,
  count: number,
  area: AreaOfCluster,
  context: ActionContext,
): DetailAction[] {
  const values = {
    distributionId: distribution.id,
    datasetId: distribution.datasetId,
    bbox: area.bbox.map(decimal).join(','),
    shape: area.shape ?? '',
  }
  return context.tools.flatMap((tool): DetailAction[] => {
    const template = tool.areaUrlTemplate
    if (!template || !allowed(tool, context.allow)) return []
    if (!toolApplies(tool, distribution)) return []
    if (template.includes('{shape}') && !area.shape) return []
    const link = httpUrl(fill(template, values))
    if (!link) return []
    const { label, description } = toolText(tool, context.lang)
    return [
      {
        kind: 'area',
        toolId: tool.id,
        label: context.labels.area(count, label),
        description,
        icon: tool.icon,
        href: link,
      },
    ]
  })
}
