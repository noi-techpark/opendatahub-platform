import { http, HttpResponse, type HttpHandler } from 'msw'
import { sanitizeProfile, type ProfileRefusal } from '@opendatahub/catalog-ui'
import type {
  DataServiceInput,
  Dataset,
  DatasetInput,
  Distribution,
  DistributionInput,
  DistributionProvider,
  DistributionSummary,
  Provider,
  ProviderInput,
  ProviderRef,
  SearchRequest,
  TimeseriesSummary,
  ToolInput,
} from '../../src/api/types.ts'
import {
  buildCatalog,
  indexTimeseries,
  partFixtures,
  project,
  schemaFixture,
  type RegisteredProvider,
} from './fixtures.ts'
import { numberedResponse } from './paging.ts'
import { facetsOf, searchRows, summaryOf, type SearchRow } from './search.ts'

let state = buildCatalog()

export function resetCatalogMocks() {
  state = buildCatalog()
}

function problem(status: number, title: string, detail: string) {
  return HttpResponse.json(
    {
      type: `https://opendatahub.com/problems/${title.toLowerCase().replaceAll(' ', '-')}`,
      title,
      status,
      detail,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const notFound = (what: string) =>
  problem(404, 'Not found', `${what} not found`)

/** A registered provider is read with the registry's current name, as the catalog joins it. */
function named(ref: ProviderRef): ProviderRef {
  const registered = ref.id ? state.providers.get(ref.id) : undefined
  return registered ? { id: registered.id, name: registered.name } : ref
}

function namedEntries(entries: DistributionProvider[]) {
  return entries.map((entry) => ({
    ...entry,
    ...(entry.provider ? { provider: named(entry.provider) } : {}),
    ...(entry.technicalProvider
      ? { technicalProvider: named(entry.technicalProvider) }
      : {}),
  }))
}

function withNames(item: Distribution): Distribution {
  return { ...item, providers: namedEntries(item.providers) }
}

function names(entry: DistributionProvider, key: string) {
  return [entry.provider, entry.technicalProvider].some(
    (ref) => ref && (ref.id ?? ref.name) === key,
  )
}

function counted(provider: RegisteredProvider): Provider {
  const live = [...state.distributions.values()].filter(
    (item) =>
      item.lifecycle !== 'retired' &&
      item.providers.some((entry) => names(entry, provider.id)),
  )
  return {
    ...provider,
    distributionCount: live.length,
    datasetCount: new Set(live.map((item) => item.datasetId)).size,
  }
}

function refusalDetail(refusal: ProfileRefusal) {
  if (refusal.kind === 'comment') return 'profile: comments are not allowed'
  if (refusal.kind === 'doctype') return 'profile: a doctype is not allowed'
  if (refusal.kind === 'unterminated')
    return 'profile: unterminated tag at the end'
  if (refusal.kind === 'tag')
    return `profile: tag <${refusal.tag}> is not allowed`
  return `profile: attribute ${refusal.attribute} on <${refusal.tag}> is not allowed`
}

/** The first reference to a provider that is not registered, as the catalog's 422 names it. */
function unregistered(entries: DistributionProvider[]) {
  for (const [index, entry] of entries.entries()) {
    for (const field of ['provider', 'technicalProvider'] as const) {
      const id = entry[field]?.id
      if (id && !state.providers.has(id))
        return `providers[${index}].${field}: provider ${id} is not registered`
    }
  }
  return undefined
}

// Fixture URLs point at the compose frontend; served from another origin they follow the request.
function localize<T>(value: T, request: Request): T {
  const origin = new URL(request.url).origin
  return JSON.parse(
    JSON.stringify(value).replaceAll('http://localhost:8000', origin),
  ) as T
}

function distributionsOf(datasetId: string) {
  return [...state.distributions.values()]
    .filter((item) => item.datasetId === datasetId)
    .sort((a, b) => a.id.localeCompare(b.id))
}

function summary(item: Distribution): DistributionSummary {
  const title: DistributionSummary['title'] = { en: item.detail.en.title }
  if (item.detail.it) title.it = item.detail.it.title
  if (item.detail.de) title.de = item.detail.de.title
  return {
    id: item.id,
    datasetId: item.datasetId,
    title,
    standard: item.standard,
    mediaType: item.mediaType,
    nature: item.nature,
    lifecycle: item.lifecycle,
    providers: namedEntries(item.providers),
    closed: item.providers.some((provider) => provider.closed),
    accessURL: item.accessURL,
    health: item.health,
  }
}

function fullDataset(id: string): Dataset | undefined {
  const stored = state.datasets.get(id)
  if (!stored) return undefined
  const services = stored.dataServices
    .map((serviceId) => state.dataServices.get(serviceId))
    .filter((service) => service !== undefined)
  return {
    ...stored,
    distributions: distributionsOf(id).map(summary),
    dataServices: services.map((service) => ({
      id: service.id,
      title: { en: service.detail.en.title },
      endpointURL: service.endpointURL,
      ...(service.endpointDescription
        ? { endpointDescription: service.endpointDescription }
        : {}),
      authentication: service.authentication,
      ...(service.documentation
        ? { documentation: service.documentation }
        : {}),
      ...(service.maxPageSize ? { maxPageSize: service.maxPageSize } : {}),
    })),
  }
}

function rows(): SearchRow[] {
  return [...state.datasets.values()]
    .filter((dataset) => state.projected.has(dataset.id))
    .map((dataset) => {
      const row: SearchRow = {
        id: dataset.id,
        detail: dataset.detail,
        hasLanguage: dataset.hasLanguage,
        categories: dataset.categories,
        tags: dataset.tags,
        owners: dataset.owners
          .filter((owner) => !owner.id || state.providers.has(owner.id))
          .map(named),
        licenses: dataset.licenses,
        standards: dataset.standards,
        natures: dataset.natures,
        ...(dataset.access ? { access: dataset.access } : {}),
        distributionCount: distributionsOf(dataset.id).filter(
          (item) => item.lifecycle !== 'retired',
        ).length,
        mediaTypes: dataset.mediaTypes,
        timeseries: dataset.timeseries ?? [],
      }
      if (dataset.lifecycle) row.lifecycle = dataset.lifecycle
      if (dataset.bbox) row.bbox = dataset.bbox
      if (dataset.preview) row.preview = dataset.preview
      if (dataset.temporal) row.temporal = dataset.temporal
      if (dataset.modified) row.modified = dataset.modified
      return row
    })
    .sort((a, b) => a.id.localeCompare(b.id))
}

function searchFromQuery(url: URL): SearchRequest {
  const query = url.searchParams
  const request: Record<string, unknown> = {}
  for (const key of [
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
  ]) {
    const values = query.getAll(key)
    if (values.length) request[key] = values
  }
  for (const key of ['q', 'temporal', 'shape', 'sort', 'lang']) {
    const value = query.get(key)
    if (value) request[key] = value
  }
  if (query.has('geospatial'))
    request.geospatial = query.get('geospatial') === 'true'
  return request as SearchRequest
}

function reproject(datasetId: string) {
  const stored = state.datasets.get(datasetId)
  if (stored)
    state.datasets.set(datasetId, project(stored, distributionsOf(datasetId)))
}

function hasIdentifier(
  params: Record<string, string | readonly string[] | undefined>,
) {
  return decodeURIComponent(String(params.id))
}

export const catalogHandlers: HttpHandler[] = [
  http.get('*/v1/datasets', ({ request }) => {
    const url = new URL(request.url)
    return numberedResponse(
      searchRows(rows(), searchFromQuery(url)).map(summaryOf),
      url,
    )
  }),
  http.get('*/v1/datasets/facets', ({ request }) =>
    HttpResponse.json(facetsOf(rows(), searchFromQuery(new URL(request.url)))),
  ),
  http.get('*/v1/datasets/:id', ({ params }) => {
    const dataset = fullDataset(hasIdentifier(params))
    return dataset ? HttpResponse.json(dataset) : notFound('dataset')
  }),
  http.put('*/v1/datasets/:id', async ({ params, request }) => {
    const id = hasIdentifier(params)
    const body = (await request.json()) as DatasetInput
    const existing = state.datasets.get(id)
    const stored = {
      id,
      aliases: body.aliases ?? [],
      detail: body.detail,
      hasLanguage: body.hasLanguage,
      categories: body.categories,
      tags: body.tags ?? [],
      owners: existing?.owners ?? [],
      licenses: existing?.licenses ?? [],
      standards: existing?.standards ?? [],
      mediaTypes: existing?.mediaTypes ?? [],
      natures: existing?.natures ?? [],
      ...(existing?.access ? { access: existing.access } : {}),
      dataServices: existing?.dataServices ?? [],
      ...(existing?.bbox ? { bbox: existing.bbox } : {}),
      ...(existing?.temporal ? { temporal: existing.temporal } : {}),
      ...(existing?.modified ? { modified: existing.modified } : {}),
    }
    state.datasets.set(id, stored)
    state.projected.add(id)
    return HttpResponse.json(fullDataset(id), { status: existing ? 200 : 201 })
  }),
  http.get('*/v1/distributions', ({ request }) => {
    const url = new URL(request.url)
    const datasetId = url.searchParams.get('datasetId')
    const standards = url.searchParams.getAll('standard')
    const entities = url.searchParams.getAll('entity')
    const natures = url.searchParams.getAll('nature')
    const lifecycles = url.searchParams.getAll('lifecycle')
    const providers = url.searchParams.getAll('provider')
    const items = [...state.distributions.values()]
      .filter((item) => !datasetId || item.datasetId === datasetId)
      .filter(
        (item) =>
          !providers.length ||
          item.providers.some((entry) =>
            providers.some((key) => names(entry, key)),
          ),
      )
      .filter(
        (item) => !standards.length || standards.includes(item.standard.name),
      )
      .filter(
        (item) =>
          !entities.length || entities.includes(item.standard.entity ?? ''),
      )
      .filter((item) => !natures.length || natures.includes(item.nature))
      .filter(
        (item) => !lifecycles.length || lifecycles.includes(item.lifecycle),
      )
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(summary)
    return numberedResponse(items, url)
  }),
  http.get('*/v1/distributions/:id/schema', ({ params }) => {
    const id = hasIdentifier(params)
    const item = state.distributions.get(id)
    if (
      !item ||
      !['opendatahub-content', 'opendatahub-timeseries'].includes(
        item.standard.name,
      ) ||
      item.nature === 'archive'
    )
      return notFound(`schema of ${id}`)
    return HttpResponse.json({ ...schemaFixture, distributionId: id })
  }),
  http.get('*/v1/admin/distributions/:id/probes', ({ params }) => {
    const item = state.distributions.get(hasIdentifier(params))
    if (!item) return notFound('distribution')
    const latest = item.latestProbe
    const items = latest
      ? Array.from({ length: 6 }, (_, index) => ({
          ...latest,
          authDetected: false,
          at: new Date(Date.parse(latest.at) - index * 3_600_000)
            .toISOString()
            .replace('.000', ''),
          latencyMs: latest.latencyMs + index * 7,
        }))
      : []
    return HttpResponse.json({ items })
  }),
  http.get('*/v1/distributions/:id/parts', ({ params, request }) => {
    const item = state.distributions.get(hasIdentifier(params))
    if (!item) return notFound('distribution')
    const parts =
      item.nature === 'archive' ? localize(partFixtures, request) : []
    return numberedResponse(parts, new URL(request.url))
  }),
  http.get('*/v1/distributions/:id', ({ params, request }) => {
    const item = state.distributions.get(hasIdentifier(params))
    return item
      ? HttpResponse.json(localize(withNames(item), request))
      : notFound('distribution')
  }),
  http.put('*/v1/distributions/:id', async ({ params, request }) => {
    const id = hasIdentifier(params)
    const body = (await request.json()) as DistributionInput
    if (!id.startsWith(`${body.datasetId}.`))
      return problem(
        409,
        'Conflict',
        `id ${id} does not start with ${body.datasetId}.`,
      )
    if (!state.datasets.has(body.datasetId))
      return notFound(`dataset ${body.datasetId}`)
    const refused = unregistered(body.providers)
    if (refused) return problem(422, 'Unprocessable Entity', refused)
    const existing = state.distributions.get(id)
    const stored: Distribution = {
      ...body,
      providers: body.providers.map((entry) => ({
        ...entry,
        ...(entry.provider?.id ? { provider: { id: entry.provider.id } } : {}),
        ...(entry.technicalProvider?.id
          ? { technicalProvider: { id: entry.technicalProvider.id } }
          : {}),
      })),
      id,
      enhancement: existing?.enhancement ?? { facts: [] },
      health: existing?.health ?? 'unknown',
      ...(existing?.latestProbe ? { latestProbe: existing.latestProbe } : {}),
      ...(existing?.unreachableSince
        ? { unreachableSince: existing.unreachableSince }
        : {}),
    }
    state.distributions.set(id, stored)
    reproject(body.datasetId)
    state.timeseries = indexTimeseries([...state.distributions.values()])
    return HttpResponse.json(withNames(stored), {
      status: existing ? 200 : 201,
    })
  }),
  http.get('*/v1/timeseries', ({ request }) => {
    const url = new URL(request.url)
    const needle = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const items = [...state.timeseries.values()]
      .filter(
        (item) =>
          !needle ||
          `${item.name} ${item.description ?? ''}`
            .toLowerCase()
            .includes(needle),
      )
      .map((item): TimeseriesSummary => ({
        ...item,
        distributions: item.distributions.length,
      }))
    return numberedResponse(items, url)
  }),
  http.get('*/v1/timeseries/:name', ({ params }) => {
    const item = state.timeseries.get(decodeURIComponent(String(params.name)))
    return item ? HttpResponse.json(item) : notFound('timeseries')
  }),
  http.get('*/v1/data-services', () =>
    HttpResponse.json({
      items: [...state.dataServices.values()].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    }),
  ),
  http.get('*/v1/data-services/:id', ({ params }) => {
    const service = state.dataServices.get(hasIdentifier(params))
    return service ? HttpResponse.json(service) : notFound('data service')
  }),
  http.put('*/v1/data-services/:id', async ({ params, request }) => {
    const id = hasIdentifier(params)
    const body = (await request.json()) as DataServiceInput
    const missing = body.servesDatasets.find(
      (datasetId) => !state.datasets.has(datasetId),
    )
    if (missing)
      return problem(409, 'Conflict', `dataset ${missing} is not registered`)
    const existing = state.dataServices.has(id)
    const stored = {
      ...body,
      authentication: body.authentication ?? 'none',
      id,
    }
    state.dataServices.set(id, stored)
    for (const dataset of state.datasets.values()) {
      const serves = body.servesDatasets.includes(dataset.id)
      const listed = dataset.dataServices.includes(id)
      if (serves && !listed) dataset.dataServices.push(id)
      if (!serves && listed)
        dataset.dataServices = dataset.dataServices.filter(
          (item) => item !== id,
        )
    }
    return HttpResponse.json(stored, { status: existing ? 200 : 201 })
  }),
  http.delete('*/v1/data-services/:id', ({ params }) => {
    const id = hasIdentifier(params)
    if (!state.dataServices.has(id)) return notFound('data service')
    const user = [...state.distributions.values()].find(
      (item) => item.accessService === id,
    )
    if (user)
      return problem(
        409,
        'Conflict',
        `distribution ${user.id} is served by ${id}`,
      )
    state.dataServices.delete(id)
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('*/v1/providers', () =>
    HttpResponse.json({
      items: [...state.providers.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((provider) => {
          const listed = counted(provider)
          delete listed.profile
          return listed
        }),
    }),
  ),
  http.get('*/v1/providers/:id', ({ params }) => {
    const provider = state.providers.get(hasIdentifier(params))
    return provider
      ? HttpResponse.json(counted(provider))
      : notFound('provider')
  }),
  http.put('*/v1/providers/:id', async ({ params, request }) => {
    const id = hasIdentifier(params)
    const body = (await request.json()) as ProviderInput
    const refusal = body.profile
      ? sanitizeProfile(body.profile).refused[0]
      : undefined
    if (refusal)
      return problem(422, 'Unprocessable Entity', refusalDetail(refusal))
    const sameName = [...state.providers.values()].find(
      (other) =>
        other.id !== id &&
        other.name.trim().toLowerCase() === body.name.trim().toLowerCase(),
    )
    if (sameName)
      return problem(
        409,
        'Conflict',
        `provider name ${body.name} is taken by ${sameName.id}`,
      )
    const existing = state.providers.has(id)
    state.providers.set(id, { ...body, id })
    return HttpResponse.json(counted({ ...body, id }), {
      status: existing ? 200 : 201,
    })
  }),
  http.delete('*/v1/providers/:id', ({ params }) => {
    const id = hasIdentifier(params)
    if (!state.providers.has(id)) return notFound('provider')
    const users = [...state.distributions.values()]
      .filter((item) => item.providers.some((entry) => names(entry, id)))
      .map((item) => item.id)
    if (users.length)
      return problem(
        409,
        'Conflict',
        `provider ${id} is still named by distributions [${users.join(' ')}]`,
      )
    state.providers.delete(id)
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('*/v1/tools', ({ request }) =>
    HttpResponse.json({ items: localize([...state.tools.values()], request) }),
  ),
  http.put('*/v1/tools/:id', async ({ params, request }) => {
    const id = hasIdentifier(params)
    const body = (await request.json()) as ToolInput
    const existing = state.tools.has(id)
    const stored = { ...body, id }
    state.tools.set(id, stored)
    return HttpResponse.json(stored, { status: existing ? 200 : 201 })
  }),
  http.delete('*/v1/tools/:id', ({ params }) => {
    const id = hasIdentifier(params)
    if (!state.tools.delete(id)) return notFound('tool')
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('*/v1/admin/distributions/:id/enhancements', ({ params }) => {
    const id = hasIdentifier(params)
    if (!state.distributions.has(id)) return notFound('distribution')
    return HttpResponse.json({ items: state.slices.get(id) ?? [] })
  }),
  http.get('*/v1/admin/datasets/:id/projection', ({ params }) => {
    const id = hasIdentifier(params)
    if (
      !state.datasets.has(id) ||
      !state.projected.has(id) ||
      id === 'skyalps-flights'
    )
      return notFound(`projection of ${id}`)
    return HttpResponse.json({
      datasetId: id,
      projectedAt: '2026-11-20T08:20:11Z',
      inputHash:
        'sha256:4e1a9c0b7d2f3e5a6c8b9d0e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
      jobId: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
    })
  }),
  http.get('*/v1/admin/timeseries', () => {
    return HttpResponse.json({
      projectedAt: '2026-11-20T08:21:05Z',
      inputHash:
        'sha256:7c2e4a1b9d0f3e6a5c8b7d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a',
      jobId: '0193a4c2-7d1e-7b3a-9c41-00000000238d',
    })
  }),
]
