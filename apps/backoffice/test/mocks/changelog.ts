import { http, HttpResponse, type HttpHandler } from 'msw'
import { sanitizeProfile, stateOf } from '@opendatahub/catalog-ui'
import type {
  ChangelogEntryAdmin,
  ChangelogEntryInput,
} from '../../src/api/types.ts'
import { numbered } from './paging.ts'

/** Ids the mock registry knows, by `type:id`; any other subject is refused as the catalog does. */
const registered = new Set([
  'collection:parking-stations',
  'dataset:parking-stations.inventory',
  'provider:municipality-of-bolzano',
  'data-service:opendatahub-timeseries-api',
])

const draft: ChangelogEntryAdmin = {
  id: '0193f0a1-5c2e-7d41-9b3a-000000000001',
  kind: 'change',
  severity: 'notice',
  title: { en: 'Parking stations gain a field' },
  subjects: [
    {
      type: 'collection',
      id: 'parking-stations',
      name: { en: 'Parking stations' },
    },
  ],
  state: 'draft',
  writerKind: 'human',
  writer: 'editor',
  writtenAt: '2026-12-02T10:00:00Z',
}

const published: ChangelogEntryAdmin = {
  id: '0193f0a1-5c2e-7d41-9b3a-000000000002',
  kind: 'deprecation',
  severity: 'breaking',
  title: { en: 'The flat endpoint drops scode', de: 'Der flache Endpunkt' },
  body: { en: '<p>Use <strong>code</strong> instead.</p>' },
  publishedAt: '2026-12-01T09:00:00Z',
  effectiveAt: '2027-03-01T00:00:00Z',
  subjects: [
    {
      type: 'data-service',
      id: 'opendatahub-timeseries-api',
      operation: 'GET /v2/flat/{stationType}',
      fields: { deprecated: ['scode'] },
      name: { en: 'Open Data Hub timeseries API' },
    },
  ],
  state: 'published',
  writerKind: 'human',
  writer: 'editor',
  writtenAt: '2026-12-01T09:00:00Z',
}

let entries = new Map<string, ChangelogEntryAdmin>()

export function resetChangelogMocks() {
  entries = new Map([draft, published].map((entry) => [entry.id, entry]))
}
resetChangelogMocks()

const problem = (status: number, detail: string) =>
  HttpResponse.json(
    { type: 'about:blank', title: 'Problem', status, detail },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )

function stored(id: string, body: ChangelogEntryInput): ChangelogEntryAdmin {
  return {
    ...body,
    id,
    subjects: (body.subjects ?? []).map((subject) => ({
      ...subject,
      name: { en: `Name of ${subject.id}` },
    })),
    state: stateOf(body, new Date()),
    writerKind: 'human',
    writer: 'carol',
    writtenAt: new Date().toISOString(),
  }
}

export const changelogHandlers: HttpHandler[] = [
  http.get('*/v1/admin/changelog', ({ request }) => {
    const url = new URL(request.url)
    const states = url.searchParams.getAll('state')
    const q = url.searchParams.get('q')?.toLowerCase()
    const items = [...entries.values()].filter(
      (entry) =>
        (!states.length || states.includes(entry.state)) &&
        (!q ||
          Object.values(entry.title).some((title) =>
            title?.toLowerCase().includes(q),
          )),
    )
    return HttpResponse.json({
      ...numbered(items, url),
      facets: { kind: [], severity: [] },
    })
  }),
  http.get('*/v1/admin/changelog/:id', ({ params }) => {
    const entry = entries.get(String(params.id))
    return entry ? HttpResponse.json(entry) : problem(404, 'not found')
  }),
  http.put('*/v1/changelog/:id', async ({ params, request }) => {
    const id = String(params.id)
    const body = (await request.json()) as ChangelogEntryInput
    const unknown = (body.subjects ?? []).find(
      (subject) => !registered.has(`${subject.type}:${subject.id}`),
    )
    if (unknown)
      return problem(
        422,
        `subjects: ${unknown.type} ${unknown.id} is not registered`,
      )
    const refused = Object.values(body.body ?? {}).some(
      (html) => html && sanitizeProfile(html).refused.length,
    )
    if (refused) return problem(422, 'body: outside the allowlist')
    const existing = entries.has(id)
    const entry = stored(id, body)
    entries.set(id, entry)
    return HttpResponse.json(entry, { status: existing ? 200 : 201 })
  }),
  http.delete('*/v1/changelog/:id', ({ params }) =>
    entries.delete(String(params.id))
      ? new HttpResponse(null, { status: 204 })
      : problem(404, 'not found'),
  ),
]
