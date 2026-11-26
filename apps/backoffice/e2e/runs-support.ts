import type { Page, Route } from '@playwright/test'

export const ids = {
  failed: '0193a4d0-0000-7000-8000-0000000000e1',
  retried: '0193a4e2-0000-7000-8000-0000000000e2',
}

const traceId = '4bf92f3577b34da6a3ce929d0e0e4736'

const base = {
  flow: 'content',
  revision: 7,
  distributionId: 'museums.pois',
  mode: 'normal',
  dismissed: false,
  force: false,
  params: {},
  traceId,
  queuedAt: '2026-11-22T12:00:00Z',
  startedAt: '2026-11-22T12:00:01Z',
  finishedAt: '2026-11-22T12:03:01Z',
  outputsExpired: false,
}

export const failedRun = {
  ...base,
  id: ids.failed,
  trigger: 'schedule',
  status: 'failed',
  failedStep: 'geometry',
  error: {
    kind: 'memory-limit',
    message: 'killed by the memory limit',
    limit: 'memoryMB=512',
  },
  steps: [
    { stepId: 'fetch', status: 'succeeded', attempts: 1 },
    { stepId: 'geometry', status: 'failed', attempts: 1 },
  ],
}

export const retriedRun = {
  ...base,
  id: ids.retried,
  trigger: 'retry',
  status: 'succeeded',
  reuseFrom: ids.failed,
  rerunSteps: ['geometry'],
  steps: [
    { stepId: 'fetch', status: 'succeeded', attempts: 0 },
    { stepId: 'geometry', status: 'succeeded', attempts: 1 },
  ],
}

const stepRuns = (run: typeof failedRun | typeof retriedRun) => [
  {
    stepId: 'fetch',
    kind: 'builtin',
    uses: 'fetch.crawl',
    status: 'succeeded',
    attempt: run === failedRun ? 1 : 0,
    maxAttempts: 3,
    finally: false,
    ...(run === retriedRun
      ? { reusedFrom: { runId: ids.failed, stepRunId: ids.failed } }
      : {}),
  },
  {
    stepId: 'geometry',
    kind: 'script',
    uses: 'content.geometry',
    scriptRevision: 4,
    status: run === failedRun ? 'failed' : 'succeeded',
    attempt: 1,
    maxAttempts: 1,
    finally: false,
    ...(run === failedRun ? { error: failedRun.error } : {}),
  },
]

const detail = (run: typeof failedRun | typeof retriedRun) => ({
  run,
  stepRuns: stepRuns(run),
  graph: { edges: [{ from: 'fetch', to: 'geometry', via: 'records' }] },
})

const file = {
  name: 'records.ndjson',
  size: 7461120,
  sha256: '2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d',
  mediaType: 'application/x-ndjson',
  lines: 513,
}

const comparison = {
  runId: ids.failed,
  againstRunId: '0193a3f0-1111-7aaa-8bbb-0c1d2e3f4a5b',
  steps: [
    {
      stepId: 'geometry',
      status: 'failed',
      againstStatus: 'succeeded',
      outputs: [
        {
          name: 'stats',
          change: 'changed',
          patch: [{ op: 'replace', path: '/none', value: 513 }],
        },
      ],
    },
  ],
}

export interface Recorded {
  retries: unknown[]
  dismissals: unknown[]
}

export interface EngineMock {
  recorded: Recorded
  /** Answers the retry with a pause conflict until a request carries `force`. */
  pauseRetry?: boolean
  /** Streams these log entries before the run ends. */
  logs?: { seq: number; level: string; message: string }[]
  pauses?: unknown[]
}

function cors(route: Route, extra: Record<string, string> = {}) {
  const origin = route.request().headers()['origin'] ?? '*'
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    vary: 'Origin',
    ...extra,
  }
}

function json(route: Route, body: unknown, status = 200, type?: string) {
  return route.fulfill({
    status,
    headers: cors(route, {
      'content-type': type ?? 'application/json',
    }),
    body: JSON.stringify(body),
  })
}

function logEvents(
  options: EngineMock,
  run: typeof failedRun | typeof retriedRun,
) {
  const entries = (options.logs ?? []).map(
    (entry) =>
      `id: ${entry.seq}\nevent: log\ndata: ${JSON.stringify({
        ...entry,
        at: '2026-11-22T12:00:03.512Z',
        runId: run.id,
        stepId: 'geometry',
        source: 'script',
      })}\n\n`,
  )
  return [...entries, `event: end\ndata: ${JSON.stringify(run)}\n\n`].join('')
}

/**
 * Stands in for the engine's run endpoints with one failed run and its retry, so every state of
 * the run pages can be reached without starting a run on the stack. Everything else goes through.
 */
export async function mockRuns(page: Page, options: EngineMock) {
  let dismissed = false
  await page.route(/\/orchestrator\//, async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()
    if (method === 'OPTIONS' && pathname.includes('/flow-runs'))
      return route.fulfill({ status: 204, headers: cors(route) })
    if (pathname === '/orchestrator/pauses' && method === 'GET')
      return json(route, options.pauses ?? [])
    if (!pathname.startsWith('/orchestrator/flow-runs')) return route.fallback()
    const rest = pathname.slice('/orchestrator/flow-runs'.length)
    if (rest === '' && method === 'GET') {
      const params = new URL(request.url()).searchParams
      const pagenumber = Number(params.get('pagenumber'))
      const pagesize = Number(params.get('pagesize'))
      if (
        params.has('limit') ||
        params.has('cursor') ||
        !(pagenumber >= 1 && pagesize >= 1)
      )
        return route.fulfill({
          status: 400,
          headers: cors(route, { 'content-type': 'application/problem+json' }),
          body: JSON.stringify({
            title: 'Bad Request',
            status: 400,
            detail: 'page with pagenumber and pagesize',
          }),
        })
      return json(route, {
        items: dismissed || pagenumber > 1 ? [] : [failedRun],
        total: dismissed ? 0 : 1,
        totalPages: dismissed ? 0 : 1,
        pagenumber,
        pagesize,
      })
    }
    if (rest === `/${ids.failed}` && method === 'GET')
      return json(route, detail(failedRun))
    if (rest === `/${ids.retried}` && method === 'GET')
      return json(route, detail(retriedRun))
    if (rest.endsWith('/logs/stream'))
      return route.fulfill({
        status: 200,
        headers: cors(route, { 'content-type': 'text/event-stream' }),
        body: logEvents(
          options,
          rest.includes(ids.retried) ? retriedRun : failedRun,
        ),
      })
    if (rest.endsWith('/compare')) return json(route, comparison)
    if (rest.includes('/steps/') && rest.endsWith('/io'))
      return json(route, {
        runId: ids.failed,
        stepId: 'geometry',
        attempt: 1,
        inputs: {
          records: {
            type: 'file',
            file: {
              ...file,
              sampleURL: `/orchestrator/flow-runs/${ids.failed}/steps/fetch/files/records?sample=20`,
            },
          },
        },
        outputs: { stats: { type: 'object', value: { GpsInfo: 513 } } },
      })
    if (rest.includes('/files/'))
      return route.fulfill({
        status: 200,
        headers: cors(route, { 'content-type': 'text/plain' }),
        body: '{"type":"Feature","properties":{"layer":"points"}}\n',
      })
    if (rest.endsWith('/dismiss') && method === 'POST') {
      options.recorded.dismissals.push(request.postDataJSON())
      dismissed = true
      return json(route, { ...failedRun, dismissed: true })
    }
    if (rest.endsWith('/retry') && method === 'POST') {
      const body = request.postDataJSON() as { force?: boolean }
      options.recorded.retries.push(body)
      if (options.pauseRetry && !body.force)
        return json(
          route,
          {
            type: 'https://opendatahub.com/problems/paused',
            title: 'Conflict',
            status: 409,
            detail: 'held',
            pauses: ['global'],
          },
          409,
          'application/problem+json',
        )
      return json(route, { ...retriedRun, status: 'queued' }, 202)
    }
    return route.fallback()
  })
}
