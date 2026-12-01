import { http, HttpResponse, type HttpHandler } from 'msw'
import { orchestratorExamples } from './contract-examples.ts'
import { actorOf, guard, holds, problem, typedProblem } from './engine-guard.ts'
import {
  checkFlowDraft,
  holdingPauses,
  isInactive,
  resetSetupMocks,
  setupHandlers,
  storedFlow,
} from './engine-setup.ts'
import { loadFlow } from '../../src/flowdoc/index.ts'
import { mockStepTypes } from './step-types.ts'
import { numberedResponse } from './paging.ts'
import { catalogClientId, type Role } from '../../src/access/roles.ts'
import type {
  FlowRun,
  FlowRunDetail,
  TestRunRequest,
  LogEntry,
  Pause,
  RunComparison,
  StepGraph,
  StepIO,
  StepRun,
  StepRunSummary,
} from '../../src/composables/engine-types.ts'

// Mocks of the flow engine endpoints, built on the contract examples so every run state can be
// reached without a backend. Times are relative to "now" so time filters and expiry stay meaningful.

function base64Json(value: unknown) {
  return btoa(JSON.stringify(value))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

// An unsigned token shaped like a Keycloak access token, for role tests and the mocked sign-in.
export function mockJwt(
  roles: Role[],
  user = 'carol',
  clientId: string = catalogClientId,
) {
  const claims = {
    preferred_username: user,
    resource_access: { [clientId]: { roles } },
  }
  return `${base64Json({ alg: 'none' })}.${base64Json(claims)}.signature`
}

export const mockRunIds = {
  failedWrite: '0193a4c2-7d1e-7b3a-9c41-5e2f8a6b1d07',
  succeeded: '0193a3f0-1111-7aaa-8bbb-0c1d2e3f4a5b',
  running: '0193a4d0-0000-7000-8000-000000000001',
  failedScript: '0193a4d0-0000-7000-8000-000000000002',
  cancelled: '0193a4d0-0000-7000-8000-000000000003',
  dismissed: '0193a4d0-0000-7000-8000-000000000004',
  expired: '0193a4d0-0000-7000-8000-000000000005',
  probe: '0193a4d0-0000-7000-8000-000000000006',
  gbfsFailed: '0193a4d0-0000-7000-8000-000000000007',
  gbfsRunning: '0193a4d0-0000-7000-8000-000000000008',
}

interface Stored {
  run: FlowRun
  stepRuns: StepRun[]
  graph: StepGraph
  logs: LogEntry[]
}

const contentGraph: StepGraph = {
  edges: [
    { from: 'fetch', to: 'geometry', via: 'records' },
    { from: 'geometry', to: 'write', via: 'features' },
    { from: 'fetch', to: 'write', via: 'records' },
  ],
}

const traceId = '4bf92f3577b34da6a3ce929d0e0e4736'
const spans: Record<string, string> = {
  fetch: '00f067aa0ba902b7',
  geometry: '53995c3f42cd8ad8',
  write: '9a1b2c3d4e5f6071',
  probe: '1a2b3c4d5e6f7081',
}

let clock = Date.now()
let created = 0
let state: Stored[] = []
let pauses: Pause[] = []

const ago = (minutes: number) =>
  new Date(clock - minutes * 60_000).toISOString().replace(/\.\d+Z$/, 'Z')

const later = (minutes: number) => ago(-minutes)

const gbfsGraph: StepGraph = {
  edges: [
    { from: 'discover', to: 'feed', via: 'feeds' },
    { from: 'feed', to: 'read', via: 'snapshot' },
    { from: 'discover', to: 'read', via: 'feeds' },
    { from: 'discover', to: 'write', via: 'discoveryVersion' },
  ],
}

const feedNames = [
  'system_information',
  'station_information',
  'station_status',
  'free_bike_status',
  'vehicle_status',
]

// A step is as active as its most active item, then as failed as its worst; a step whose items
// were all skipped is skipped.
function aggregate(rows: StepRun[]): StepRunSummary['status'] {
  const has = (...statuses: StepRun['status'][]) =>
    rows.some((row) => statuses.includes(row.status))
  if (has('running')) return 'running'
  if (has('queued')) return 'queued'
  if (has('waiting')) return 'waiting'
  if (has('failed')) return 'failed'
  if (has('cancelled')) return 'cancelled'
  if (has('pending')) return 'pending'
  if (rows.every((row) => row.status === 'skipped')) return 'skipped'
  return 'succeeded'
}

// One summary per step, in the order the steps first appear; a forEach step counts its items.
function summarise(rows: StepRun[]): StepRunSummary[] {
  const order: string[] = []
  for (const row of rows)
    if (!order.includes(row.stepId)) order.push(row.stepId)
  return order.map((stepId) => {
    const own = rows.filter((row) => row.stepId === stepId)
    const each = own.some((row) => row.item !== undefined)
    return {
      stepId,
      status: each ? aggregate(own) : own[0]!.status,
      attempts: Math.max(...own.map((row) => row.attempt)),
      ...(each ? { items: own.length } : {}),
    }
  })
}

function summaries(
  entries: [string, StepRunSummary['status'], number][],
): StepRunSummary[] {
  return entries.map(([stepId, status, attempts]) => ({
    stepId,
    status,
    attempts,
  }))
}

function stepRun(
  stepId: string,
  status: StepRun['status'],
  extra: Partial<StepRun> = {},
): StepRun {
  const builtin = stepId !== 'geometry'
  return {
    stepId,
    kind: builtin ? 'builtin' : 'script',
    uses: builtin
      ? stepId === 'fetch'
        ? 'fetch.crawl'
        : stepId === 'write'
          ? 'write.enhancement'
          : 'probe.http'
      : 'content.geometry',
    ...(builtin ? {} : { scriptRevision: 4 }),
    status,
    attempt: status === 'pending' ? 0 : 1,
    maxAttempts: stepId === 'geometry' ? 1 : 3,
    finally: stepId === 'write',
    spanId: spans[stepId] ?? spans.probe!,
    ...extra,
  }
}

function log(
  runId: string,
  seq: number,
  minutesAgo: number,
  stepId: string | undefined,
  level: LogEntry['level'],
  message: string,
  extra: Partial<LogEntry> = {},
): LogEntry {
  return {
    seq,
    at: new Date(clock - minutesAgo * 60_000).toISOString(),
    runId,
    ...(stepId ? { stepId, attempt: 1 } : {}),
    level,
    source: stepId ? 'script' : 'engine',
    message,
    traceId,
    ...(stepId ? { spanId: spans[stepId] } : {}),
    ...extra,
  }
}

function baseRun(id: string, overrides: Partial<FlowRun>): FlowRun {
  return {
    ...orchestratorExamples.listFlowRuns.items[0],
    id,
    dismissed: false,
    steps: [],
    ...overrides,
  } as FlowRun
}

// Runs of the dataset and catalog flows; the lists show them only when asked for their flow, which
// keeps the counts of the other runs stable.
const hiddenFlows = ['gbfs', 'projection', 'timeseries-index']

function targetRun(
  id: string,
  flow: string,
  target: { datasetId?: string },
  status: FlowRun['status'],
  minutes: number,
  extra: Partial<FlowRun> = {},
): Stored {
  const failed = status === 'failed'
  return {
    run: baseRun(id, {
      flow,
      distributionId: undefined,
      datasetId: undefined,
      ...target,
      trigger: 'after-run',
      status,
      failedStep: failed ? 'write' : undefined,
      error: failed
        ? {
            kind: 'retryable',
            message: 'catalog answered 503 Service Unavailable',
          }
        : undefined,
      queuedAt: ago(minutes),
      startedAt: ago(minutes),
      finishedAt: ago(minutes - 0.1),
      steps: summaries([
        ['write', status === 'failed' ? 'failed' : 'succeeded', 1],
      ]),
      ...extra,
    }),
    stepRuns: [
      stepRun('write', failed ? 'failed' : 'succeeded', {
        startedAt: ago(minutes),
        finishedAt: ago(minutes - 0.1),
      }),
    ],
    graph: { edges: [] },
    logs: [log(id, 1, minutes, undefined, 'info', 'run finished')],
  }
}

function failedWrite(): Stored {
  const id = mockRunIds.failedWrite
  const example = orchestratorExamples.listFlowRuns.items[0]!
  return {
    run: {
      ...example,
      queuedAt: ago(62),
      startedAt: ago(62),
      finishedAt: ago(59),
      outputsExpireAt: later(60 * 24 * 13),
      steps: summaries([
        ['fetch', 'succeeded', 1],
        ['geometry', 'succeeded', 1],
        ['write', 'failed', 3],
      ]),
    },
    stepRuns: [
      stepRun('fetch', 'succeeded', {
        startedAt: ago(62),
        finishedAt: ago(61),
        metrics: [{ name: 'pages', value: 3 }],
      }),
      stepRun('geometry', 'succeeded', {
        startedAt: ago(61),
        finishedAt: ago(60),
        scriptRevision: 4,
      }),
      stepRun('write', 'failed', {
        attempt: 3,
        startedAt: ago(60),
        finishedAt: ago(59),
        error: example!.error,
      }),
    ],
    graph: contentGraph,
    logs: [
      log(id, 1, 62, 'fetch', 'info', 'crawling 3 pages', { source: 'worker' }),
      log(id, 2, 61, 'geometry', 'warn', 'record has no position', {
        fields: { record: 'smgpoi12345' },
      }),
      log(id, 3, 60, 'write', 'error', 'PUT enhancements/content: 503', {
        source: 'worker',
      }),
      log(id, 4, 59, undefined, 'error', 'step write failed after 3 attempts'),
    ],
  }
}

function failedScript(): Stored {
  const id = mockRunIds.failedScript
  const error = {
    kind: 'memory-limit' as const,
    message: 'killed by the memory limit',
    limit: 'memoryMB=512',
    exitCode: -9,
    traceback:
      'Traceback (most recent call last):\n  File "content.geometry@4", line 48, in point_of\nMemoryError',
  }
  return {
    run: baseRun(id, {
      distributionId: 'activities-and-pois.content',
      status: 'failed',
      failedStep: 'geometry',
      error,
      queuedAt: ago(300),
      startedAt: ago(300),
      finishedAt: ago(296),
      outputsExpireAt: later(60 * 24 * 13),
      steps: summaries([
        ['fetch', 'succeeded', 1],
        ['geometry', 'failed', 1],
        ['write', 'succeeded', 1],
      ]),
      traceId: '6d2a8f0b3c5e7a9b1d3f5a7c9e0b2d4f',
    }),
    stepRuns: [
      stepRun('fetch', 'succeeded', {
        startedAt: ago(300),
        finishedAt: ago(298),
      }),
      stepRun('geometry', 'failed', {
        startedAt: ago(298),
        finishedAt: ago(296),
        error,
        metrics: [
          { name: 'worker.peak_memory_bytes', value: 536870912, unit: 'By' },
        ],
      }),
      stepRun('write', 'succeeded', {
        startedAt: ago(296),
        finishedAt: ago(295.5),
      }),
    ],
    graph: contentGraph,
    logs: [
      log(id, 1, 298, 'geometry', 'info', 'summarising 8731 records'),
      log(id, 2, 296, 'geometry', 'error', 'MemoryError', { source: 'worker' }),
      log(
        id,
        3,
        295.8,
        'write',
        'info',
        'run failed at geometry: recorded the failed slice',
        {
          source: 'worker',
        },
      ),
    ],
  }
}

function running(): Stored {
  const id = mockRunIds.running
  const detail = orchestratorExamples.getFlowRun
  return {
    run: {
      ...detail.run,
      id,
      distributionId: 'parking-stations.bolzano.inventory',
      queuedAt: ago(2),
      startedAt: ago(2),
      outputsExpireAt: later(60 * 24 * 14),
      steps: summaries([
        ['fetch', 'succeeded', 1],
        ['geometry', 'running', 1],
        ['write', 'pending', 0],
      ]),
    },
    stepRuns: [
      stepRun('fetch', 'succeeded', {
        startedAt: ago(2),
        finishedAt: ago(1.5),
      }),
      stepRun('geometry', 'running', {
        startedAt: ago(1.5),
        progress: { done: 320, total: 513, message: 'records', at: ago(0.1) },
      }),
      stepRun('write', 'pending'),
    ],
    graph: contentGraph,
    logs: [
      log(id, 1, 1.5, 'geometry', 'info', 'summarising 513 records'),
      log(id, 2, 1.4, 'geometry', 'warn', 'record has no position', {
        fields: { record: 'smgpoi12345' },
      }),
      log(id, 3, 1.2, 'geometry', 'info', 'half way'),
      log(id, 4, 1.0, 'geometry', 'debug', 'cache warm'),
      log(id, 5, 0.8, 'geometry', 'info', 'features written'),
      log(id, 6, 0.5, 'geometry', 'info', 'done'),
    ],
  }
}

function succeeded(
  id: string,
  flow: string,
  distributionId: string,
  minutes: number,
): Stored {
  const probe = flow === 'probe'
  return {
    run: baseRun(id, {
      flow,
      distributionId,
      status: 'succeeded',
      failedStep: undefined,
      error: undefined,
      queuedAt: ago(minutes),
      startedAt: ago(minutes),
      finishedAt: ago(minutes - 0.5),
      steps: probe
        ? summaries([['probe', 'succeeded', 1]])
        : summaries([
            ['fetch', 'succeeded', 1],
            ['geometry', 'succeeded', 1],
            ['write', 'succeeded', 1],
          ]),
      traceId: '7e3b9a1c4d6f8b0a2c4e6a8c0e1f3b5d',
    }),
    stepRuns: probe
      ? [
          stepRun('probe', 'succeeded', {
            startedAt: ago(minutes),
            finishedAt: ago(minutes - 0.5),
          }),
        ]
      : ['fetch', 'geometry', 'write'].map((stepId) =>
          stepRun(stepId, 'succeeded', {
            startedAt: ago(minutes),
            finishedAt: ago(minutes - 0.5),
          }),
        ),
    graph: probe ? { edges: [] } : contentGraph,
    logs: [log(id, 1, minutes, undefined, 'info', 'run finished')],
  }
}

const gbfsUses: Record<string, string> = {
  discover: 'gbfs.discover',
  feed: 'fetch.download',
  read: 'gbfs.read',
  write: 'catalog.enhancement',
}

function gbfsRow(
  stepId: string,
  status: StepRun['status'],
  extra: Partial<StepRun> = {},
): StepRun {
  return {
    stepId,
    kind: stepId === 'read' ? 'go' : 'builtin',
    uses: gbfsUses[stepId]!,
    status,
    attempt: ['pending', 'skipped'].includes(status) ? 0 : 1,
    maxAttempts: stepId === 'feed' ? 3 : 1,
    finally: stepId === 'write',
    ...extra,
  }
}

const feedRow = (item: number, status: StepRun['status'], extra = {}) =>
  gbfsRow('feed', status, { item, ...extra })

const feedUrl = (item: number) =>
  `https://gbfs.otp.opendatahub.com/bz/2.1/${feedNames[item]}.json`

function gbfsFailed(): Stored {
  const id = mockRunIds.gbfsFailed
  const error = {
    kind: 'retryable' as const,
    message: `GET ${feedUrl(3)}: 503 Service Unavailable`,
  }
  const stepRuns = [
    gbfsRow('discover', 'succeeded', {
      startedAt: ago(31),
      finishedAt: ago(30.8),
    }),
    ...[0, 1, 2].map((item) =>
      feedRow(item, 'succeeded', {
        startedAt: ago(30.7),
        finishedAt: ago(30.5),
      }),
    ),
    feedRow(3, 'failed', {
      attempt: 3,
      startedAt: ago(30.7),
      finishedAt: ago(29),
      error,
    }),
    feedRow(4, 'skipped', { skipReason: 'not-reached' }),
    gbfsRow('read', 'skipped', { skipReason: 'not-reached' }),
    gbfsRow('write', 'succeeded', {
      startedAt: ago(29),
      finishedAt: ago(28.9),
    }),
  ]
  const feedLog = (
    seq: number,
    minutes: number,
    item: number,
    message: string,
  ) =>
    log(id, seq, minutes, 'feed', 'info', message, { source: 'worker', item })
  return {
    run: baseRun(id, {
      flow: 'gbfs',
      revision: 1,
      distributionId: 'bike-sharing.bolzano',
      status: 'failed',
      failedStep: 'feed',
      error,
      params: {},
      queuedAt: ago(31),
      startedAt: ago(31),
      finishedAt: ago(28.9),
      outputsExpireAt: later(60 * 24 * 13),
      steps: summarise(stepRuns),
    }),
    stepRuns,
    graph: gbfsGraph,
    logs: [
      log(id, 1, 31, 'discover', 'info', 'gbfs.json lists 5 feeds', {
        source: 'worker',
      }),
      feedLog(2, 30.6, 0, `downloaded ${feedUrl(0)}`),
      feedLog(3, 30.6, 1, `downloaded ${feedUrl(1)}`),
      feedLog(4, 30.6, 2, `downloaded ${feedUrl(2)}`),
      log(id, 5, 30.5, 'feed', 'warn', `GET ${feedUrl(3)}: 503`, {
        source: 'worker',
        item: 3,
      }),
      log(id, 6, 29.5, 'feed', 'warn', `GET ${feedUrl(3)}: 503`, {
        source: 'worker',
        item: 3,
        attempt: 2,
      }),
      log(id, 7, 29, 'feed', 'error', `GET ${feedUrl(3)}: 503`, {
        source: 'worker',
        item: 3,
        attempt: 3,
      }),
      log(id, 8, 28.9, undefined, 'error', 'step feed failed: item 3'),
    ],
  }
}

function gbfsRunning(): Stored {
  const id = mockRunIds.gbfsRunning
  const stepRuns = [
    gbfsRow('discover', 'succeeded', {
      startedAt: ago(2),
      finishedAt: ago(1.9),
    }),
    ...[0, 1].map((item) =>
      feedRow(item, 'succeeded', {
        startedAt: ago(1.8),
        finishedAt: ago(1.6),
      }),
    ),
    ...[2, 3].map((item) =>
      feedRow(item, 'running', {
        startedAt: ago(1.5),
        progress: {
          done: 120 * item,
          total: 960,
          message: 'KiB',
          at: ago(0.1),
        },
      }),
    ),
    feedRow(4, 'pending'),
    gbfsRow('read', 'pending'),
    gbfsRow('write', 'pending'),
  ]
  return {
    run: baseRun(id, {
      flow: 'gbfs',
      revision: 1,
      distributionId: 'bike-sharing.merano',
      status: 'running',
      failedStep: undefined,
      error: undefined,
      params: {},
      queuedAt: ago(2),
      startedAt: ago(2),
      outputsExpireAt: later(60 * 24 * 14),
      steps: summarise(stepRuns),
    }),
    stepRuns,
    graph: gbfsGraph,
    logs: [
      log(id, 1, 2, 'discover', 'info', 'gbfs.json lists 5 feeds', {
        source: 'worker',
      }),
      log(id, 2, 1.7, 'feed', 'info', `downloaded ${feedUrl(0)}`, {
        source: 'worker',
        item: 0,
      }),
      log(id, 3, 1.6, 'feed', 'info', `downloaded ${feedUrl(1)}`, {
        source: 'worker',
        item: 1,
      }),
      log(id, 4, 1.4, 'feed', 'info', `downloading ${feedUrl(2)}`, {
        source: 'worker',
        item: 2,
      }),
      log(id, 5, 1.3, 'feed', 'info', `downloading ${feedUrl(3)}`, {
        source: 'worker',
        item: 3,
      }),
    ],
  }
}

function cancelled(): Stored {
  const id = mockRunIds.cancelled
  return {
    run: baseRun(id, {
      distributionId: 'museums.pois',
      status: 'cancelled',
      failedStep: undefined,
      error: undefined,
      cancelRequestedBy: 'bob',
      queuedAt: ago(500),
      startedAt: ago(500),
      finishedAt: ago(498),
      outputsExpireAt: later(60 * 24 * 12),
      steps: summaries([
        ['fetch', 'succeeded', 1],
        ['geometry', 'cancelled', 1],
        ['write', 'cancelled', 0],
      ]),
    }),
    stepRuns: [
      stepRun('fetch', 'succeeded', {
        startedAt: ago(500),
        finishedAt: ago(499),
      }),
      stepRun('geometry', 'cancelled', { startedAt: ago(499) }),
      stepRun('write', 'cancelled'),
    ],
    graph: contentGraph,
    logs: [log(id, 1, 498, undefined, 'warn', 'cancel requested by bob')],
  }
}

function dismissed(): Stored {
  const base = failedWrite()
  const id = mockRunIds.dismissed
  return {
    ...base,
    run: {
      ...base.run,
      id,
      distributionId: 'timeseries.example',
      queuedAt: ago(1500),
      startedAt: ago(1500),
      finishedAt: ago(1497),
      dismissed: true,
      dismissedBy: 'bob',
      dismissedAt: ago(1400),
      dismissReason: 'Upstream outage, fixed by the next scheduled run',
    },
    logs: [],
  }
}

function expired(): Stored {
  const base = failedWrite()
  return {
    ...base,
    run: {
      ...base.run,
      id: mockRunIds.expired,
      distributionId: 'archive.example',
      queuedAt: ago(60 * 24 * 20),
      startedAt: ago(60 * 24 * 20),
      finishedAt: ago(60 * 24 * 20 - 3),
      outputsExpireAt: ago(60 * 24 * 6),
      outputsExpired: true,
    },
    logs: [],
  }
}

export function resetEngineMocks() {
  clock = Date.now()
  created = 0
  state = [
    failedWrite(),
    failedScript(),
    running(),
    gbfsFailed(),
    gbfsRunning(),
    cancelled(),
    dismissed(),
    expired(),
    targetRun(
      '0193a4d2-0000-7000-8000-000000000001',
      'projection',
      { datasetId: 'parking-stations' },
      'succeeded',
      900,
    ),
    targetRun(
      '0193a4d2-0000-7000-8000-000000000101',
      'timeseries-index',
      {},
      'succeeded',
      800,
    ),
    targetRun(
      '0193a4d2-0000-7000-8000-000000000100',
      'timeseries-index',
      {},
      'failed',
      1200,
      { trigger: 'schedule' },
    ),
    succeeded(mockRunIds.succeeded, 'content', 'museums.pois', 400),
    succeeded(mockRunIds.probe, 'probe', 'museums.pois', 20),
    ...Array.from({ length: 24 }, (_, index) =>
      succeeded(
        `0193a4d1-0000-7000-8000-${String(index).padStart(12, '0')}`,
        'probe',
        `fillers.${index}`,
        30 + index * 20,
      ),
    ),
  ]
  state.sort((a, b) => Date.parse(b.run.queuedAt) - Date.parse(a.run.queuedAt))
  pauses = [...orchestratorExamples.listPauses]
  resetSetupMocks()
}

resetEngineMocks()

const find = (id: string) => state.find((item) => item.run.id === id)
const notFound = (id: string) =>
  problem(404, 'Not found', `run ${id} not found`)

function descendants(graph: StepGraph, from: string[]) {
  const found = new Set(from)
  for (let grew = true; grew;) {
    grew = false
    for (const edge of graph.edges)
      if (found.has(edge.from) && !found.has(edge.to)) {
        found.add(edge.to)
        grew = true
      }
  }
  return found
}

function covering(run: FlowRun) {
  return holdingPauses(pauses, run.flow, run.distributionId)
}

function gbfsIo(item: Stored, stepId: string, index: number): StepIO {
  const files = `/orchestrator/flow-runs/${item.run.id}/steps/feed/files/snapshot`
  const row = item.stepRuns.find(
    (step) =>
      step.stepId === stepId && (stepId !== 'feed' || step.item === index),
  )
  const base = {
    runId: item.run.id,
    stepId,
    attempt: row?.reusedFrom ? 0 : Math.max(row?.attempt ?? 1, 1),
    ...(stepId === 'feed' ? { item: index } : {}),
    ...(row?.reusedFrom ? { reusedFrom: row.reusedFrom } : {}),
  }
  const feeds = feedNames.map((name) => ({
    name,
    url: feedUrl(feedNames.indexOf(name)),
  }))
  if (stepId === 'discover')
    return {
      ...base,
      inputs: {
        url: {
          type: 'string',
          value: 'https://gbfs.otp.opendatahub.com/bz/2.1/gbfs.json',
        },
      },
      outputs: {
        feeds: { type: 'list', value: feeds },
        names: { type: 'list', value: feedNames },
      },
    }
  if (stepId === 'feed')
    return {
      ...base,
      inputs: { url: { type: 'string', value: feedUrl(index) } },
      outputs:
        row?.status === 'succeeded'
          ? {
              snapshot: {
                type: 'file',
                file: {
                  name: `${feedNames[index]}.json`,
                  size: 2048 + index,
                  sha256: String(index).repeat(64).slice(0, 64),
                  mediaType: 'application/json',
                  sampleURL: `${files}?item=${index}&sample=20`,
                },
              },
              sourceVersion: {
                type: 'string',
                value: `sha256:${String(index).repeat(8)}`,
              },
            }
          : {},
    }
  return {
    ...base,
    inputs: {
      feeds: { type: 'list', value: feedNames.map((name) => `${name}.json`) },
      names: { type: 'list', value: feedNames },
    },
    outputs: {},
  }
}

function ioFor(item: Stored, stepId: string, index = 0): StepIO {
  if (item.run.flow === 'gbfs') return gbfsIo(item, stepId, index)
  const example = orchestratorExamples.getStepIO
  const row = item.stepRuns.find((step) => step.stepId === stepId)
  const base: Pick<StepIO, 'runId' | 'stepId' | 'attempt' | 'reusedFrom'> = {
    runId: item.run.id,
    stepId,
    attempt: row?.reusedFrom ? 0 : 1,
    ...(row?.reusedFrom ? { reusedFrom: row.reusedFrom } : {}),
  }
  const files = (step: string, output: string) =>
    example.outputs.features.file && {
      ...example.outputs.features.file,
      sampleURL: `/orchestrator/flow-runs/${item.run.id}/steps/${step}/files/${output}?sample=20`,
    }
  if (stepId === 'geometry')
    return {
      ...base,
      inputs: {
        ...example.inputs,
        records: {
          ...example.inputs.records,
          file: {
            ...example.inputs.records.file!,
            sampleURL: `/orchestrator/flow-runs/${item.run.id}/steps/fetch/files/records?sample=20`,
          },
        },
      },
      outputs:
        item.run.status === 'failed' && item.run.failedStep === 'geometry'
          ? {}
          : {
              ...example.outputs,
              features: { type: 'file', file: files('geometry', 'features')! },
            },
    }
  if (stepId === 'fetch')
    return {
      ...base,
      inputs: { sources: example.inputs.sources },
      outputs: {
        records: {
          type: 'file',
          file: {
            ...example.inputs.records.file!,
            sampleURL: `/orchestrator/flow-runs/${item.run.id}/steps/fetch/files/records?sample=20`,
          },
        },
      },
    }
  return {
    ...base,
    inputs: {
      features: { type: 'file', file: files('geometry', 'features')! },
    },
    outputs: {},
  }
}

// Reading file content needs the operator role, so a viewer is given no link to a sample.
function withoutSamples(io: StepIO): StepIO {
  const strip = (values: StepIO['inputs']) =>
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => {
        if (!value.file) return [name, value]
        const file = { ...value.file }
        delete file.sampleURL
        return [name, { ...value, file }]
      }),
    )
  return { ...io, inputs: strip(io.inputs), outputs: strip(io.outputs) }
}

function sampleText(output: string, lines: number) {
  const row = (index: number) =>
    output === 'records'
      ? `{"Id":"smgpoi${index}","Detail":{"en":{"Title":"Point ${index}"}}}`
      : orchestratorExamples.getStepFile.trim()
  return (
    Array.from({ length: Math.min(lines, 20) }, (_, i) => row(i)).join('\n') +
    '\n'
  )
}

function comparison(item: Stored, against: string): RunComparison {
  const example = orchestratorExamples.compareFlowRun
  return { ...example, runId: item.run.id, againstRunId: against }
}

function sse(item: Stored, lastEventId: string | null) {
  const after = lastEventId ? Number(lastEventId) : 0
  const live = item.run.status === 'running'
  // A live run's stream drops once after three entries; the client resumes with Last-Event-ID.
  const limit = live && after === 0 ? 3 : Infinity
  const parts: string[] = []
  const entries = item.logs.filter(
    (entry) => entry.seq > after && entry.seq <= limit,
  )
  for (const entry of entries)
    parts.push(
      `id: ${entry.seq}\nevent: log\ndata: ${JSON.stringify(entry)}\n\n`,
    )
  for (const row of item.stepRuns.filter((step) => step.progress))
    if (live)
      parts.push(
        `event: progress\ndata: ${JSON.stringify({ stepId: row.stepId, ...(row.item !== undefined ? { item: row.item } : {}), progress: row.progress })}\n\n`,
      )
  if (live && after > 0) {
    item.run.status = 'succeeded'
    item.run.finishedAt = ago(0)
    item.stepRuns = item.stepRuns.map((step) => ({
      ...step,
      status: 'succeeded',
      attempt: 1,
      progress: undefined,
    }))
    item.run.steps = summarise(item.stepRuns)
  }
  if (!live || after > 0)
    parts.push(`event: end\ndata: ${JSON.stringify(item.run)}\n\n`)
  return new HttpResponse(parts.join(''), {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  })
}

let attemptCount = 0

// The one row of a step that took the outputs of an attempt that ran in `source`; the link points
// at the attempt that executed, never at another reuse.
function reusedRow(source: Stored, row: StepRun): StepRun {
  attemptCount++
  const executed = row.reusedFrom ?? {
    runId: source.run.id,
    stepRunId: `0193a4b0-6000-7a10-8e21-${String(attemptCount).padStart(12, '0')}`,
  }
  return {
    ...row,
    status: 'succeeded',
    attempt: 0,
    reusedFrom: executed,
    startedAt: undefined,
    finishedAt: undefined,
    progress: undefined,
    error: undefined,
  }
}

// A step is told apart by its id, an item of a forEach step by its id and position.
const rowKey = (row: Pick<StepRun, 'stepId' | 'item'>) =>
  row.item === undefined ? row.stepId : `${row.stepId}#${row.item}`

// What a new run takes from `source`: every succeeded step, or item of one, that is neither
// forced, nor a `finally` step, nor a step whose outputs were released.
function reusable(source: Stored, rerun: Set<string>, finals: Set<string>) {
  if (source.run.outputsExpired) return new Set<string>()
  return new Set(
    source.stepRuns
      .filter(
        (row) =>
          row.status === 'succeeded' &&
          !rerun.has(row.stepId) &&
          !finals.has(row.stepId),
      )
      .map(rowKey),
  )
}

// A retry is a new run; it is answered as queued and is already finished when it is read.
function retried(item: Stored, fromStep: string | undefined, actor: string) {
  created++
  const id = `0193a4e2-0000-7000-8000-${String(created).padStart(12, '0')}`
  const finals = new Set(
    item.stepRuns.filter((row) => row.finally).map((row) => row.stepId),
  )
  const rerun = fromStep
    ? descendants(item.graph, [fromStep])
    : new Set<string>()
  const reused = reusable(item, rerun, finals)
  const stepRuns = item.stepRuns.map((row) =>
    reused.has(rowKey(row))
      ? reusedRow(item, row)
      : {
          ...row,
          status: 'succeeded' as const,
          attempt: 1,
          skipReason: undefined,
          error: undefined,
          metrics: undefined,
          progress: undefined,
          reusedFrom: undefined,
          startedAt: ago(1),
          finishedAt: ago(0.5),
        },
  )
  const run = baseRun(id, {
    ...item.run,
    id,
    trigger: 'retry',
    reuseFrom: item.run.id,
    ...(fromStep ? { rerunSteps: [...rerun] } : {}),
    requestedBy: actor,
    status: 'succeeded',
    failedStep: undefined,
    error: undefined,
    dismissed: false,
    dismissedBy: undefined,
    dismissedAt: undefined,
    dismissReason: undefined,
    cancelRequestedBy: undefined,
    queuedAt: ago(1),
    startedAt: ago(1),
    finishedAt: ago(0.5),
    outputsExpired: false,
    outputsExpireAt: later(60 * 24 * 14),
    steps: summarise(stepRuns),
  })
  state.unshift({
    run,
    stepRuns,
    graph: item.graph,
    logs: [
      log(id, 1, 1, undefined, 'info', `retry of run ${item.run.id}`),
      ...stepRuns
        .filter((row) => !row.reusedFrom)
        .map((row, index) =>
          log(id, index + 2, 0.8, row.stepId, 'info', `${row.uses} done`, {
            ...(row.item !== undefined ? { item: row.item } : {}),
          }),
        ),
    ],
  })
  item.run.dismissed = true
  item.run.dismissedBy = actor
  item.run.dismissedAt = ago(0)
  item.run.dismissReason = `retried as ${id}`
  return { ...run, status: 'queued' as const }
}

interface Planned {
  id: string
  kind: 'builtin' | 'go' | 'script'
  uses: string
  after: string[]
  finally: boolean
}

function planOf(content: string): Planned[] {
  const flow = loadFlow(content)
  const steps = flow.definition?.steps
  const list = Array.isArray(steps) ? (steps as Record<string, unknown>[]) : []
  return list.map((step) => ({
    id: String(step.id),
    kind: step.kind as Planned['kind'],
    uses: String(step.uses),
    after: flow.graph.dependencies(String(step.id)),
    finally: step.finally === true,
  }))
}

// The step and everything it needs, in file order.
function neededFor(plan: Planned[], until: string | undefined) {
  if (!until) return new Set(plan.map((step) => step.id))
  const needed = new Set<string>()
  const visit = (id: string) => {
    if (needed.has(id)) return
    needed.add(id)
    plan.find((step) => step.id === id)?.after.forEach(visit)
  }
  visit(until)
  return needed
}

function experimentLogs(
  id: string,
  plan: Planned[],
  needed: Set<string>,
  dry: boolean,
): LogEntry[] {
  const logs: LogEntry[] = []
  let seq = 0
  for (const step of plan) {
    if (!needed.has(step.id)) continue
    logs.push(log(id, ++seq, 1, step.id, 'info', `${step.uses} started`))
    if (dry && /write|ingest/.test(step.uses))
      logs.push(
        log(
          id,
          ++seq,
          1,
          step.id,
          'info',
          'dry run: payload validated, nothing written',
        ),
      )
    logs.push(log(id, ++seq, 0.5, step.id, 'info', `${step.uses} done`))
  }
  logs.push(log(id, ++seq, 0, undefined, 'info', 'run finished'))
  return logs
}

// A test run is answered as queued and is already finished when it is read.
function experiment(
  request: Request,
  input: {
    flow: string
    revision: number
    plan: Planned[]
    needed: Set<string>
    dry: boolean
    draft: boolean
    distributionId?: string
    datasetId?: string
    reuse?: { source: Stored; rerun: Set<string> }
    params?: Record<string, unknown>
  },
) {
  created++
  const id = `0193a4f0-0000-7000-8000-${String(created).padStart(12, '0')}`
  const reused = input.reuse
    ? reusable(
        input.reuse.source,
        input.reuse.rerun,
        new Set(input.plan.filter((step) => step.finally).map((s) => s.id)),
      )
    : new Set<string>()
  const taken = (id: string) => input.needed.has(id) && reused.has(id)
  const steps = input.plan.map((step) => ({
    stepId: step.id,
    status: input.needed.has(step.id)
      ? ('succeeded' as const)
      : ('skipped' as const),
    attempts: input.needed.has(step.id) && !taken(step.id) ? 1 : 0,
  }))
  const run = baseRun(id, {
    flow: input.flow,
    revision: input.revision,
    trigger: 'test',
    mode: input.dry ? 'dry-run' : 'normal',
    draft: input.draft,
    requestedBy: actorOf(request),
    status: 'succeeded',
    failedStep: undefined,
    error: undefined,
    force: true,
    params: input.params ?? {},
    queuedAt: ago(1),
    startedAt: ago(1),
    finishedAt: ago(0.5),
    outputsExpireAt: later(60 * 24 * 14),
    steps,
    ...(input.distributionId ? { distributionId: input.distributionId } : {}),
    ...(input.datasetId ? { datasetId: input.datasetId } : {}),
    ...(input.reuse
      ? {
          reuseFrom: input.reuse.source.run.id,
          ...(input.reuse.rerun.size
            ? { rerunSteps: [...input.reuse.rerun] }
            : {}),
        }
      : {}),
  })
  const edges = input.plan.flatMap((step) =>
    step.after.map((from) => ({ from, to: step.id })),
  )
  state.unshift({
    run,
    stepRuns: input.plan.map((step) =>
      input.needed.has(step.id)
        ? taken(step.id)
          ? reusedRow(
              input.reuse!.source,
              input.reuse!.source.stepRuns.find(
                (row) => row.stepId === step.id,
              )!,
            )
          : {
              ...stepRun(step.id, 'succeeded', {
                startedAt: ago(1),
                finishedAt: ago(0.5),
              }),
              kind: step.kind,
              uses: step.uses,
              finally: step.finally,
              ...(step.kind === 'script'
                ? { scriptRevision: 4 }
                : { scriptRevision: undefined }),
            }
        : {
            ...stepRun(step.id, 'pending'),
            kind: step.kind,
            uses: step.uses,
            finally: step.finally,
            status: 'skipped' as const,
            skipReason: 'not-reached' as const,
          },
    ),
    graph: { edges },
    logs: experimentLogs(
      id,
      input.plan,
      new Set([...input.needed].filter((step) => !reused.has(step))),
      input.dry,
    ),
  })
  return { ...run, status: 'queued' as const }
}

const latestNormal = (run: FlowRun) =>
  state.find(
    (item) =>
      item.run.flow === run.flow &&
      item.run.distributionId === run.distributionId &&
      item.run.mode === 'normal',
  )

// What a test run reuses from and which steps it forces. A run that writes may reuse only from
// the latest run of its flow and target.
function reuseOf(body: TestRunRequest, dry: boolean) {
  if (!body.reuseFrom) return undefined
  const source = find(body.reuseFrom)
  if (!source)
    return unprocessable([
      { path: 'reuseFrom', message: `run ${body.reuseFrom} not found` },
    ])
  if (!dry && latestNormal(source.run) !== source)
    return typedProblem(
      409,
      'newer-run',
      `run ${latestNormal(source.run)?.run.id} of ${source.run.flow} is newer than ${source.run.id}`,
    )
  return { source, rerun: new Set(body.rerunSteps ?? []) }
}

const unprocessable = (problems: { path: string; message: string }[]) =>
  HttpResponse.json(
    {
      type: 'https://opendatahub.com/problems/invalid-run',
      title: 'Invalid run',
      status: 422,
      detail: `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`,
      problems,
    },
    { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
  )

export const engineHandlers: HttpHandler[] = [
  ...setupHandlers({
    pauses: () => pauses,
    lastRun: (flow, distributionId) => {
      const run = state
        .map((item) => item.run)
        .find(
          (item) =>
            item.flow === flow && item.distributionId === distributionId,
        )
      return run
        ? {
            id: run.id,
            status: run.status,
            ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
          }
        : undefined
    },
  }),
  // Browser specs start from the same state: the preview server keeps its module state.
  http.post('*/orchestrator/mock-reset', () => {
    resetEngineMocks()
    return new HttpResponse(null, { status: 204 })
  }),
  http.get('*/orchestrator/steps', ({ request }) => {
    const denied = guard(request, 'pipeline-viewer')
    return denied ?? HttpResponse.json(mockStepTypes)
  }),
  http.get('*/orchestrator/queues', ({ request }) => {
    const denied = guard(request, 'pipeline-viewer')
    return denied ?? HttpResponse.json(orchestratorExamples.getEngineQueues)
  }),
  http.get('*/orchestrator/pauses', ({ request }) => {
    const denied = guard(request, 'pipeline-viewer')
    return denied ?? HttpResponse.json(pauses)
  }),
  http.get('*/orchestrator/flow-runs', ({ request }) => {
    const denied = guard(request, 'pipeline-viewer')
    if (denied) return denied
    const url = new URL(request.url)
    const statuses = url.searchParams.getAll('status')
    const flow = url.searchParams.get('flow')
    const distribution = url.searchParams.get('distributionId')
    const dataset = url.searchParams.get('datasetId')
    const dismissedFilter = url.searchParams.get('dismissed')
    const trigger = url.searchParams.get('trigger')
    const queuedAfter = url.searchParams.get('queuedAfter')
    const items = state
      .map((item) => item.run)
      .filter((run) => !hiddenFlows.includes(run.flow) || flow === run.flow)
      .filter((run) =>
        trigger ? run.trigger === trigger : run.trigger !== 'test',
      )
      .filter(
        (run) =>
          (!statuses.length || statuses.includes(run.status)) &&
          (!flow || run.flow === flow) &&
          (!distribution || run.distributionId === distribution) &&
          (!dataset || run.datasetId === dataset) &&
          (queuedAfter === null ||
            Date.parse(run.queuedAt) >= Date.parse(queuedAfter)) &&
          (dismissedFilter === null ||
            run.dismissed === (dismissedFilter === 'true')),
      )
    return numberedResponse(items, url)
  }),
  http.post('*/orchestrator/flow-runs', async ({ request }) => {
    const denied = guard(request, 'pipeline-operator')
    if (denied) return denied
    const body = (await request.json()) as {
      flow: string
      distributionId?: string
      datasetId?: string
      force?: boolean
    }
    if (isInactive(body.flow))
      return typedProblem(
        409,
        'flow-inactive',
        `flow ${body.flow} is inactive; activate a revision to run it`,
      )
    const holding = covering({
      flow: body.flow,
      distributionId: body.distributionId,
    } as FlowRun)
    if (holding.length && !body.force)
      return typedProblem(
        409,
        'paused',
        `held by the pause ${holding.join(', ')}; set force to run anyway`,
        { pauses: holding },
      )
    const active = state.find(
      (item) =>
        item.run.flow === body.flow &&
        item.run.distributionId === body.distributionId &&
        item.run.datasetId === body.datasetId &&
        (item.run.status === 'queued' || item.run.status === 'running'),
    )
    if (active)
      return typedProblem(
        409,
        'run-active',
        `run ${active.run.id} of ${body.flow} is ${active.run.status}`,
      )
    created++
    const id = `0193a4e0-0000-7000-8000-${String(created).padStart(12, '0')}`
    const run = baseRun(id, {
      flow: body.flow,
      distributionId: body.distributionId,
      datasetId: body.datasetId,
      trigger: 'manual',
      requestedBy: 'alice',
      status: 'queued',
      failedStep: undefined,
      error: undefined,
      queuedAt: ago(0),
      startedAt: undefined,
      finishedAt: undefined,
      steps: summaries([['fetch', 'pending', 0]]),
    })
    state.unshift({
      run,
      stepRuns: [stepRun('fetch', 'pending')],
      graph: { edges: [] },
      logs: [],
    })
    return HttpResponse.json(run, { status: 202 })
  }),
  http.post('*/orchestrator/flow-runs/test', async ({ request }) => {
    const denied = guard(request, 'pipeline-author')
    if (denied) return denied
    const body = (await request.json()) as TestRunRequest
    const stored = storedFlow(body.flow, body.revision)
    if (!stored) return problem(404, 'Not found', `flow ${body.flow} not found`)
    const dry = body.dryRun ?? true
    const draftScripts = Object.values(body.scripts ?? {}).some(
      (override) => override.content !== undefined,
    )
    if (!dry && (body.content !== undefined || draftScripts))
      return unprocessable([
        {
          path: 'dryRun',
          message:
            'a run that is not a dry run needs stored revisions: no draft flow and no draft script',
        },
      ])
    const content = body.content ?? stored.content
    if (body.content !== undefined) {
      const checked = checkFlowDraft(body.content)
      if (!checked.valid) return unprocessable(checked.problems)
    }
    const plan = planOf(content)
    if (body.untilStep && !plan.some((step) => step.id === body.untilStep))
      return unprocessable([
        {
          path: 'untilStep',
          message: `the flow has no step ${body.untilStep}`,
        },
      ])
    const reuse = reuseOf(body, dry)
    if (reuse instanceof Response) return reuse
    const run = experiment(request, {
      flow: body.flow,
      revision: stored.revision,
      plan,
      needed: neededFor(plan, body.untilStep),
      dry,
      draft: body.content !== undefined || draftScripts,
      ...(reuse ? { reuse } : {}),
      ...(body.distributionId ? { distributionId: body.distributionId } : {}),
      ...(body.datasetId ? { datasetId: body.datasetId } : {}),
      ...(body.params ? { params: body.params } : {}),
    })
    return HttpResponse.json(run, { status: 202 })
  }),
  http.get('*/orchestrator/flow-runs/:runId', ({ request, params }) => {
    const denied = guard(request, 'pipeline-viewer')
    if (denied) return denied
    const item = find(String(params.runId))
    if (!item) return notFound(String(params.runId))
    const detail: FlowRunDetail = {
      run: item.run,
      stepRuns: item.stepRuns,
      graph: item.graph,
    }
    return HttpResponse.json(detail)
  }),
  http.post(
    '*/orchestrator/flow-runs/:runId/retry',
    async ({ request, params }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const item = find(String(params.runId))
      if (!item) return notFound(String(params.runId))
      const body = (await request.json().catch(() => ({}))) as {
        fromStep?: string
        force?: boolean
      }
      if (item.run.status !== 'failed' && item.run.status !== 'cancelled')
        return problem(409, 'Conflict', `run is ${item.run.status}`)
      const holding = covering(item.run)
      if (holding.length && !body.force)
        return typedProblem(
          409,
          'paused',
          `held by the pause ${holding.join(', ')}; set force to run anyway`,
          { pauses: holding },
        )
      const other = state.find(
        (candidate) =>
          candidate !== item &&
          candidate.run.flow === item.run.flow &&
          candidate.run.distributionId === item.run.distributionId &&
          (candidate.run.status === 'queued' ||
            candidate.run.status === 'running'),
      )
      if (other)
        return typedProblem(
          409,
          'run-active',
          `run ${other.run.id} of ${item.run.flow} is ${other.run.status}; retry after it ends`,
        )
      const newer = state.find(
        (candidate) =>
          candidate !== item &&
          candidate.run.flow === item.run.flow &&
          candidate.run.distributionId === item.run.distributionId &&
          candidate.run.mode === 'normal' &&
          candidate.run.queuedAt > item.run.queuedAt,
      )
      if (newer)
        return typedProblem(
          409,
          'newer-run',
          `run ${newer.run.id} of ${item.run.flow} is newer; retrying ${item.run.id} would write older data over newer`,
        )
      if (
        body.fromStep &&
        !item.run.steps.some((s) => s.stepId === body.fromStep)
      )
        return unprocessable([
          {
            path: 'fromStep',
            message: `the flow has no step ${body.fromStep}`,
          },
        ])
      return HttpResponse.json(retried(item, body.fromStep, actorOf(request)), {
        status: 202,
      })
    },
  ),
  http.post('*/orchestrator/flow-runs/:runId/cancel', ({ request, params }) => {
    const denied = guard(request, 'pipeline-operator')
    if (denied) return denied
    const item = find(String(params.runId))
    if (!item) return notFound(String(params.runId))
    if (item.run.status === 'running' || item.run.status === 'queued') {
      item.run.status = 'cancelled'
      item.run.cancelRequestedBy = 'alice'
      item.run.finishedAt = ago(0)
      item.run.steps = item.run.steps.map((step) =>
        ['running', 'pending', 'queued', 'waiting'].includes(step.status)
          ? { ...step, status: 'cancelled' as const }
          : step,
      )
    }
    return HttpResponse.json(item.run, { status: 202 })
  }),
  http.post(
    '*/orchestrator/flow-runs/:runId/dismiss',
    async ({ request, params }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const item = find(String(params.runId))
      if (!item) return notFound(String(params.runId))
      if (item.run.status !== 'failed' && item.run.status !== 'cancelled')
        return problem(409, 'Conflict', `run is ${item.run.status}`)
      const body = (await request.json().catch(() => ({}))) as {
        reason?: string
      }
      item.run.dismissed = true
      item.run.dismissedBy = 'alice'
      item.run.dismissedAt = ago(0)
      if (body.reason) item.run.dismissReason = body.reason
      return HttpResponse.json(item.run)
    },
  ),
  http.get('*/orchestrator/flow-runs/:runId/compare', ({ request, params }) => {
    const denied = guard(request, 'pipeline-viewer')
    if (denied) return denied
    const item = find(String(params.runId))
    if (!item) return notFound(String(params.runId))
    const experiment = item.run.trigger === 'test'
    if (
      item.run.flow !== 'content' ||
      (item.run.status === 'succeeded' && !experiment)
    )
      return problem(404, 'Not found', 'no succeeded run to compare with')
    return HttpResponse.json(comparison(item, mockRunIds.succeeded))
  }),
  http.get(
    '*/orchestrator/flow-runs/:runId/steps/:stepId/io',
    ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = find(String(params.runId))
      if (!item) return notFound(String(params.runId))
      const index = new URL(request.url).searchParams.get('item')
      const io = ioFor(
        item,
        String(params.stepId),
        index === null ? undefined : Number(index),
      )
      return HttpResponse.json(
        holds(request, 'pipeline-operator') ? io : withoutSamples(io),
      )
    },
  ),
  http.get(
    '*/orchestrator/flow-runs/:runId/steps/:stepId/files/:output',
    ({ request, params }) => {
      const denied = guard(request, 'pipeline-operator')
      if (denied) return denied
      const url = new URL(request.url)
      const output = String(params.output)
      const sample = url.searchParams.get('sample')
      if (sample)
        return new HttpResponse(sampleText(output, Number(sample)), {
          headers: { 'Content-Type': 'text/plain' },
        })
      const location = `${url.origin}/orchestrator/mock-download/${output}`
      if (url.searchParams.get('redirect') === 'false')
        return HttpResponse.json({
          url: location,
          expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        })
      return new HttpResponse(null, {
        status: 302,
        headers: { Location: location },
      })
    },
  ),
  http.get(
    '*/orchestrator/mock-download/:output',
    ({ params }) =>
      new HttpResponse(sampleText(String(params.output), 20), {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': 'attachment',
        },
      }),
  ),
  http.get(
    '*/orchestrator/flow-runs/:runId/steps/:stepId/logs',
    ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = find(String(params.runId))
      if (!item) return notFound(String(params.runId))
      const index = new URL(request.url).searchParams.get('item')
      return HttpResponse.json({
        items: item.logs.filter(
          (entry) =>
            entry.stepId === params.stepId &&
            (index === null || entry.item === Number(index)),
        ),
      })
    },
  ),
  http.get(
    '*/orchestrator/flow-runs/:runId/logs/stream',
    ({ request, params }) => {
      const denied = guard(request, 'pipeline-viewer')
      if (denied) return denied
      const item = find(String(params.runId))
      if (!item) return notFound(String(params.runId))
      return sse(item, request.headers.get('Last-Event-ID'))
    },
  ),
]
