import { computed, onScopeDispose, toValue, type MaybeRefOrGetter } from 'vue'
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/vue-query'
import type { OrchestratorClient } from '@opendatahub/api'
import { orchestrator } from '../api/client.ts'
import { readAllPages } from '../api/paging.ts'
import { ApiError, result, retryRead, succeeded } from '../api/result.ts'
import { useSessionState } from '@opendatahub/auth/vue'
import { config, session } from '../session.ts'
import { runActive } from '../components/pipelines/engine.ts'
import { inWindow, sinceCutoff, type RunListFilter } from './engine-filters.ts'
import { keepWithinList } from './use-paging.ts'

import { problemResult } from './engine-problems.ts'
import type {
  Binding,
  BindingInput,
  BindingSchedule,
  BindingScope,
  FlowRunStatus,
  FlowRevision,
  FlowRevisionInput,
  FlowRun,
  FlowRunPage,
  FlowValidation,
  Script,
  ScriptRevision,
  ScriptRevisionInput,
  TestRunRequest,
} from './engine-types.ts'
import { useRunStream } from './use-run-stream.ts'

export const engineOrigin = config.catalogApiUrl

export const engine: OrchestratorClient = orchestrator

export const engineKeys = {
  all: ['engine'] as const,
  runs: (filter: RunListFilter) => ['engine', 'runs', filter] as const,
  run: (id: string) => ['engine', 'run', id] as const,
  flows: ['engine', 'flows'] as const,
  stepTypes: ['engine', 'step-types'] as const,
  pauses: ['engine', 'pauses'] as const,
  flowSummaries: ['engine', 'flows', 'summaries'] as const,
  flow: (name: string) => ['engine', 'flows', 'detail', name] as const,
  flowRevision: (name: string, revision: number | undefined) =>
    ['engine', 'flows', 'revision', name, revision ?? 'active'] as const,
  scripts: ['engine', 'scripts'] as const,
  script: (name: string) => ['engine', 'scripts', 'detail', name] as const,
  revisions: (kind: RevisionKind, name: string) =>
    ['engine', kind, 'revisions', name] as const,
  diff: (
    kind: RevisionKind,
    name: string,
    revision: number,
    against: number | undefined,
  ) => ['engine', kind, 'diff', name, revision, against ?? null] as const,
  bindings: (filter: BindingFilter) => ['engine', 'bindings', filter] as const,
  binding: (id: string) => ['engine', 'binding', id] as const,
  bindingHistory: (id: string) => ['engine', 'binding', id, 'history'] as const,
  distributionFlows: (id: string) =>
    ['engine', 'distribution-flows', id] as const,
  allDistributionFlows: (filter: {
    standard: string
    nature: string
    flow?: string
  }) => ['engine', 'distribution-flows', 'all', filter] as const,
  io: (id: string, step: string, item?: number) =>
    ['engine', 'io', id, step, item ?? null] as const,
  compare: (id: string, against?: string) =>
    ['engine', 'compare', id, against ?? null] as const,
}

const listInterval = 15_000
const pauseInterval = 30_000

export const runPageSize = 20

async function fetchFlowRuns(
  current: RunListFilter,
  paging: { cursor: string; limit: number },
  signal?: AbortSignal,
) {
  return result(
    await engine.GET('/orchestrator/flow-runs', {
      params: {
        query: {
          ...(current.flow ? { flow: current.flow } : {}),
          ...(current.distributionId
            ? { distributionId: current.distributionId }
            : {}),
          ...(current.datasetId ? { datasetId: current.datasetId } : {}),
          ...(current.trigger ? { trigger: current.trigger } : {}),
          ...(current.status.length ? { status: current.status } : {}),
          ...(current.hideDismissed ? { dismissed: false } : {}),
          limit: paging.limit,
          ...(paging.cursor ? { cursor: paging.cursor } : {}),
        },
      },
      signal,
    }),
  )
}

function runsKey(
  filter: RunListFilter,
  paging: { cursor?: string; limit?: number },
) {
  return [
    ...engineKeys.runs(filter),
    { cursor: paging.cursor ?? '', limit: paging.limit ?? runPageSize },
  ] as const
}

// The contract has no time filter: a page is cut at the window and the cursor of the page that
// reaches behind it is dropped, so the list ends there.
function cutAtWindow(page: FlowRunPage, since: RunListFilter['since']) {
  const cutoff = sinceCutoff(since)
  const last = page.items[page.items.length - 1]
  const reachesBehind = last !== undefined && !inWindow(last, cutoff)
  return {
    ...page,
    items: page.items.filter((run) => inWindow(run, cutoff)),
    nextCursor: reachesBehind ? undefined : page.nextCursor,
  }
}

/** The page of runs that `cursor` opens, as the list shows it, read through the query cache. */
export async function readRunPage(
  client: QueryClient,
  filter: RunListFilter,
  paging: { cursor: string; limit: number },
) {
  const page = await client.fetchQuery({
    queryKey: runsKey(filter, paging),
    queryFn: ({ signal }) => fetchFlowRuns(filter, paging, signal),
    staleTime: 60_000,
    retry: retryRead,
  })
  return cutAtWindow(page, filter.since)
}

// One page of the runs.
export function useFlowRuns(
  filter: MaybeRefOrGetter<RunListFilter>,
  enabled: MaybeRefOrGetter<boolean> = true,
  paging: {
    cursor?: MaybeRefOrGetter<string>
    limit?: MaybeRefOrGetter<number>
  } = {},
) {
  const key = computed(() =>
    runsKey(toValue(filter), {
      cursor: toValue(paging.cursor),
      limit: toValue(paging.limit),
    }),
  )
  return useQuery({
    enabled: computed(() => toValue(enabled)),
    queryKey: key,
    queryFn: ({ signal }) =>
      fetchFlowRuns(
        toValue(filter),
        {
          cursor: toValue(paging.cursor) ?? '',
          limit: toValue(paging.limit) ?? runPageSize,
        },
        signal,
      ),
    select: (page: FlowRunPage) => cutAtWindow(page, toValue(filter).since),
    placeholderData: keepWithinList(() => key.value),
    retry: retryRead,
    refetchInterval: listInterval,
  })
}

export function useFlowNames() {
  return useQuery({
    queryKey: engineKeys.flows,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/flows', { signal })).map(
        (flow) => flow.name,
      ),
    retry: retryRead,
    staleTime: 5 * 60_000,
  })
}

export function usePauses() {
  return useQuery({
    queryKey: engineKeys.pauses,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/pauses', { signal })),
    retry: retryRead,
    refetchInterval: pauseInterval,
  })
}

export function useFlowRun(
  runId: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => engineKeys.run(toValue(runId))),
    enabled: computed(() => Boolean(toValue(runId)) && toValue(enabled)),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/flow-runs/{runId}', {
          params: { path: { runId: toValue(runId) } },
          signal,
        }),
      ),
    retry: retryRead,
    refetchInterval: (query) =>
      runActive(query.state.data?.run) ? 5000 : false,
  })
}

// Follows a run's logs, progress and step changes; every step change refreshes the run.
export function useLiveRun(runId: MaybeRefOrGetter<string>) {
  const client = useQueryClient()
  const { recovered } = useSessionState()
  let timer: ReturnType<typeof setTimeout> | undefined
  const refresh = () => {
    void client.invalidateQueries({ queryKey: engineKeys.run(toValue(runId)) })
  }
  onScopeDispose(() => clearTimeout(timer))
  return useRunStream(runId, {
    url: (id) =>
      `${engineOrigin}/orchestrator/flow-runs/${encodeURIComponent(id)}/logs/stream`,
    bearer: () => '',
    fetcher: (input, init) => session.fetch(input, init),
    resumeOn: () => recovered.value,
    onStep: () => {
      if (timer === undefined)
        timer = setTimeout(() => {
          timer = undefined
          refresh()
        }, 500)
    },
    onEnd: (run: FlowRun) => {
      client.setQueryData(
        engineKeys.run(toValue(runId)),
        (previous?: { run: FlowRun }) =>
          previous ? { ...previous, run } : previous,
      )
      refresh()
      void client.invalidateQueries({ queryKey: ['engine', 'runs'] })
    },
  })
}

function afterRunChange(client: ReturnType<typeof useQueryClient>, id: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: engineKeys.run(id) }),
    client.invalidateQueries({ queryKey: ['engine', 'runs'] }),
  ])
}

export function useRetryRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      runId: string
      fromStep?: string
      force?: boolean
    }) =>
      result(
        await engine.POST('/orchestrator/flow-runs/{runId}/retry', {
          params: { path: { runId: input.runId } },
          body: {
            ...(input.fromStep ? { fromStep: input.fromStep } : {}),
            force: input.force ?? false,
          },
        }),
      ),
    onSuccess: (_, input) => afterRunChange(client, input.runId),
  })
}

// The retry of an ended run, when there is one: the newest `retry` run of its flow and target whose
// `reuseFrom` is this run. The engine keeps no link from the retried run to its retry and offers no
// filter on `reuseFrom`, so the pages are read, newest first, until the run is found or the runs
// are older than the one asked about.
export function useRetriedAs(run: MaybeRefOrGetter<FlowRun | undefined>) {
  return useQuery({
    queryKey: computed(
      () => ['engine', 'runs', 'retried-as', toValue(run)?.id ?? ''] as const,
    ),
    queryFn: async ({ signal }): Promise<FlowRun | null> => {
      const source = toValue(run)!
      let cursor: string | undefined
      do {
        const page = result(
          await engine.GET('/orchestrator/flow-runs', {
            params: {
              query: {
                flow: source.flow,
                trigger: 'retry',
                limit: 50,
                ...(cursor ? { cursor } : {}),
                ...(source.distributionId
                  ? { distributionId: source.distributionId }
                  : {}),
                ...(source.datasetId ? { datasetId: source.datasetId } : {}),
              },
            },
            signal,
          }),
        )
        const found = page.items.find((item) => item.reuseFrom === source.id)
        if (found) return found
        const oldest = page.items.at(-1)
        if (oldest && oldest.queuedAt < source.queuedAt) return null
        cursor = page.nextCursor
      } while (cursor)
      return null
    },
    enabled: computed(() => {
      const source = toValue(run)
      return source?.status === 'failed' || source?.status === 'cancelled'
    }),
    retry: retryRead,
  })
}

export function useCancelRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: { runId: string; reason: string }) =>
      result(
        await engine.POST('/orchestrator/flow-runs/{runId}/cancel', {
          params: { path: { runId: input.runId } },
          body: input.reason ? { reason: input.reason } : {},
        }),
      ),
    onSuccess: (_, input) => afterRunChange(client, input.runId),
  })
}

export function useDismissRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: { runId: string; reason: string }) =>
      result(
        await engine.POST('/orchestrator/flow-runs/{runId}/dismiss', {
          params: { path: { runId: input.runId } },
          body: input.reason ? { reason: input.reason } : {},
        }),
      ),
    onSuccess: (_, input) => afterRunChange(client, input.runId),
  })
}

export function useCreateFlowRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: { run: FlowRun; force?: boolean }) =>
      result(
        await engine.POST('/orchestrator/flow-runs', {
          body: {
            flow: input.run.flow,
            ...(input.run.distributionId
              ? { distributionId: input.run.distributionId }
              : {}),
            ...(input.run.datasetId ? { datasetId: input.run.datasetId } : {}),
            force: input.force ?? false,
          },
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ['engine', 'runs'] }),
  })
}

export function useStepIO(
  runId: MaybeRefOrGetter<string>,
  stepId: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean>,
  item: MaybeRefOrGetter<number | undefined> = undefined,
) {
  return useQuery({
    queryKey: computed(() =>
      engineKeys.io(toValue(runId), toValue(stepId), toValue(item)),
    ),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/flow-runs/{runId}/steps/{stepId}/io', {
          params: {
            path: { runId: toValue(runId), stepId: toValue(stepId) },
            ...(toValue(item) !== undefined
              ? { query: { item: toValue(item) } }
              : {}),
          },
          signal,
        }),
      ),
    enabled: computed(() => Boolean(toValue(stepId)) && toValue(enabled)),
    retry: retryRead,
  })
}

// A 404 means there is no earlier succeeded run to compare with.
export function useRunComparison(
  runId: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => engineKeys.compare(toValue(runId))),
    queryFn: async ({ signal }) => {
      try {
        return result(
          await engine.GET('/orchestrator/flow-runs/{runId}/compare', {
            params: { path: { runId: toValue(runId) } },
            signal,
          }),
        )
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    enabled: computed(() => toValue(enabled)),
    retry: retryRead,
  })
}

export interface StepFileChoice {
  // Which file to take when an output and an input of the step share the name.
  side?: 'input' | 'output'
  // The entry of a forEach step the file belongs to.
  item?: number
}

function choiceQuery(choice: StepFileChoice) {
  return {
    ...(choice.side === undefined ? {} : { side: choice.side }),
    ...(choice.item === undefined ? {} : { item: choice.item }),
  }
}

export async function loadStepSample(
  runId: string,
  stepId: string,
  output: string,
  lines = 20,
  choice: StepFileChoice = {},
) {
  const response = await engine.GET(
    '/orchestrator/flow-runs/{runId}/steps/{stepId}/files/{output}',
    {
      params: {
        path: { runId, stepId, output },
        query: { sample: lines, ...choiceQuery(choice) },
      },
      parseAs: 'text',
    },
  )
  return result(response)
}

export class DownloadLinkMissing extends Error {
  constructor() {
    super('The engine did not return a download link.')
    this.name = 'DownloadLinkMissing'
  }
}

// The engine hands back a presigned link instead of a redirect, because a fetch that sends the
// bearer token cannot follow a redirect to the storage; the browser then saves the file itself,
// streaming it, instead of this page holding the whole file as a Blob.
export async function downloadStepFile(
  runId: string,
  stepId: string,
  output: string,
  fileName: string,
  choice: StepFileChoice = {},
) {
  const response = await engine.GET(
    '/orchestrator/flow-runs/{runId}/steps/{stepId}/files/{output}',
    {
      params: {
        path: { runId, stepId, output },
        query: { redirect: false, ...choiceQuery(choice) },
      },
    },
  )
  const link = result(response) as { url?: string }
  if (!link.url) throw new DownloadLinkMissing()
  const anchor = document.createElement('a')
  anchor.href = link.url
  anchor.download = fileName
  anchor.rel = 'noopener'
  anchor.click()
}

export type RevisionKind = 'flows' | 'scripts'

export interface BindingFilter {
  flow?: string
  scope?: BindingScope
  datasetId?: string
  distributionId?: string
  paused?: boolean
  lastStatus?: FlowRunStatus
}

export const revisionPage = 20
const maxPageSize = 200

export function useFlows() {
  return useQuery({
    queryKey: engineKeys.flowSummaries,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/flows', { signal })),
    retry: retryRead,
    refetchInterval: listInterval,
  })
}

export function useFlow(
  name: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => engineKeys.flow(toValue(name))),
    enabled: computed(() => Boolean(toValue(name)) && toValue(enabled)),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/flows/{flow}', {
          params: { path: { flow: toValue(name) } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}

// The active revision when no revision is given; its definition declares the typed params.
export function useFlowRevision(
  name: MaybeRefOrGetter<string>,
  revision: MaybeRefOrGetter<number | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() =>
      engineKeys.flowRevision(toValue(name), toValue(revision)),
    ),
    queryFn: async ({ signal }): Promise<FlowRevision> => {
      const wanted = toValue(revision)
      if (wanted === undefined)
        return result(
          await engine.GET('/orchestrator/flows/{flow}', {
            params: { path: { flow: toValue(name) } },
            signal,
          }),
        ).active
      return result(
        await engine.GET('/orchestrator/flows/{flow}/revisions/{revision}', {
          params: { path: { flow: toValue(name), revision: wanted } },
          signal,
        }),
      )
    },
    enabled: computed(() => Boolean(toValue(name)) && toValue(enabled)),
    retry: retryRead,
    staleTime: 60_000,
  })
}

export function useScripts() {
  return useQuery({
    queryKey: engineKeys.scripts,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/scripts', { signal })),
    retry: retryRead,
    refetchInterval: listInterval,
  })
}

export function useScript(
  name: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => engineKeys.script(toValue(name))),
    enabled: computed(() => toValue(enabled)),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/scripts/{script}', {
          params: { path: { script: toValue(name) } },
          signal,
        }),
      ),
    retry: retryRead,
  })
}

async function fetchRevisions(
  kind: RevisionKind,
  name: string,
  paging: { pagenumber: number; pagesize: number },
  signal?: AbortSignal,
) {
  if (kind === 'flows')
    return result(
      await engine.GET('/orchestrator/flows/{flow}/revisions', {
        params: { path: { flow: name }, query: paging },
        signal,
      }),
    )
  return result(
    await engine.GET('/orchestrator/scripts/{script}/revisions', {
      params: { path: { script: name }, query: paging },
      signal,
    }),
  )
}

export function useRevisions(
  kind: RevisionKind,
  name: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
  page: MaybeRefOrGetter<number> = 1,
) {
  const key = computed(
    () =>
      [
        ...engineKeys.revisions(kind, toValue(name)),
        { page: toValue(page) },
      ] as const,
  )
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      fetchRevisions(
        kind,
        toValue(name),
        { pagenumber: toValue(page), pagesize: revisionPage },
        signal,
      ),
    placeholderData: keepWithinList(() => key.value),
    enabled: computed(() => Boolean(toValue(name)) && toValue(enabled)),
    retry: retryRead,
  })
}

// Every revision of one flow or script, for a picker that lists them all.
export function useAllRevisions(
  kind: RevisionKind,
  name: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(
      () => [...engineKeys.revisions(kind, toValue(name)), 'all'] as const,
    ),
    queryFn: ({ signal }) =>
      readAllPages((pagenumber) =>
        fetchRevisions(
          kind,
          toValue(name),
          { pagenumber, pagesize: maxPageSize },
          signal,
        ),
      ),
    enabled: computed(() => Boolean(toValue(name)) && toValue(enabled)),
    retry: retryRead,
  })
}

// Without `against` the server diffs against the parent revision.
export function useRevisionDiff(
  kind: RevisionKind,
  name: MaybeRefOrGetter<string>,
  revision: MaybeRefOrGetter<number | undefined>,
  against: MaybeRefOrGetter<number | undefined>,
) {
  return useQuery({
    queryKey: computed(() =>
      engineKeys.diff(
        kind,
        toValue(name),
        toValue(revision) ?? 0,
        toValue(against),
      ),
    ),
    queryFn: async ({ signal }) => {
      const current = toValue(revision)!
      const query = toValue(against) ? { against: toValue(against)! } : {}
      if (kind === 'flows')
        return result(
          await engine.GET(
            '/orchestrator/flows/{flow}/revisions/{revision}/diff',
            {
              params: {
                path: { flow: toValue(name), revision: current },
                query,
              },
              signal,
            },
          ),
        )
      return result(
        await engine.GET(
          '/orchestrator/scripts/{script}/revisions/{revision}/diff',
          {
            params: {
              path: { script: toValue(name), revision: current },
              query,
            },
            signal,
          },
        ),
      )
    },
    enabled: computed(() => toValue(revision) !== undefined),
    retry: retryRead,
  })
}

export function useScriptRevisionSource(
  name: MaybeRefOrGetter<string>,
  revision: MaybeRefOrGetter<number | undefined>,
) {
  return useQuery({
    queryKey: computed(() => [
      'engine',
      'scripts',
      'revision',
      toValue(name),
      toValue(revision) ?? null,
    ]),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET(
          '/orchestrator/scripts/{script}/revisions/{revision}',
          {
            params: {
              path: { script: toValue(name), revision: toValue(revision)! },
            },
            signal,
          },
        ),
      ),
    enabled: computed(() => toValue(revision) !== undefined),
    retry: retryRead,
    staleTime: 60_000,
  })
}

export interface SavedScript {
  revision: ScriptRevision
  // False when the source equals the newest revision and nothing was stored.
  stored: boolean
}

function afterScriptChange(client: ReturnType<typeof useQueryClient>) {
  return client.invalidateQueries({ queryKey: engineKeys.scripts })
}

// Stores a new revision, creating the script when the name is new. A failure carries the
// engine's problems: 422 lists compile or validation problems with lines, 409 means stale.
export function useSaveScriptRevision() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      name: string
      body: ScriptRevisionInput
    }): Promise<SavedScript> => {
      const response = await engine.POST(
        '/orchestrator/scripts/{script}/revisions',
        { params: { path: { script: input.name } }, body: input.body },
      )
      return {
        revision: problemResult(response),
        stored: response.response.status === 201,
      }
    },
    onSuccess: () => afterScriptChange(client),
  })
}

// "One fix fixes all": runs that start afterwards use the revision; no flow revision is created.
export function useActivateScript() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      name: string
      revision: number
      message: string
    }): Promise<Script> =>
      problemResult(
        await engine.POST('/orchestrator/scripts/{script}/activate', {
          params: { path: { script: input.name } },
          body: {
            revision: input.revision,
            message: input.message,
            force: false,
          },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        afterScriptChange(client),
        client.invalidateQueries({
          queryKey: ['engine', 'distribution-flows'],
        }),
      ]),
  })
}

export function useBindings(
  filter: MaybeRefOrGetter<BindingFilter>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() => engineKeys.bindings(toValue(filter))),
    queryFn: async ({ signal }) => {
      const current = toValue(filter)
      return result(
        await engine.GET('/orchestrator/bindings', {
          params: {
            query: {
              ...(current.flow ? { flow: current.flow } : {}),
              ...(current.scope ? { scope: current.scope } : {}),
              ...(current.datasetId ? { datasetId: current.datasetId } : {}),
              ...(current.distributionId
                ? { distributionId: current.distributionId }
                : {}),
              ...(current.paused !== undefined
                ? { paused: current.paused }
                : {}),
              ...(current.lastStatus ? { lastStatus: current.lastStatus } : {}),
            },
          },
          signal,
        }),
      )
    },
    enabled: computed(() => toValue(enabled)),
    retry: retryRead,
  })
}

export function useBinding(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => engineKeys.binding(toValue(id))),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/bindings/{bindingId}', {
          params: { path: { bindingId: toValue(id) } },
          signal,
        }),
      ),
    enabled: computed(() => Boolean(toValue(id))),
    retry: retryRead,
  })
}

export function useBindingHistory(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => engineKeys.bindingHistory(toValue(id))),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/bindings/{bindingId}/history', {
          params: { path: { bindingId: toValue(id) } },
          signal,
        }),
      ),
    enabled: computed(() => Boolean(toValue(id))),
    retry: retryRead,
  })
}

// What the engine does for one distribution: the API resolves the rules, never the browser.
export function useDistributionFlows(
  distributionId: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: computed(() =>
      engineKeys.distributionFlows(toValue(distributionId)),
    ),
    queryFn: async ({ signal }) =>
      result(
        await engine.GET('/orchestrator/distributions/{distributionId}/flows', {
          params: { path: { distributionId: toValue(distributionId) } },
          signal,
        }),
      ),
    enabled: computed(
      () => Boolean(toValue(distributionId)) && toValue(enabled),
    ),
    retry: retryRead,
    refetchInterval: listInterval,
  })
}

function afterBindingChange(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['engine', 'bindings'] }),
    client.invalidateQueries({ queryKey: ['engine', 'binding'] }),
    client.invalidateQueries({ queryKey: ['engine', 'distribution-flows'] }),
  ])
}

// Creates the binding, or replaces it at the version it was read at.
export function useSaveBinding() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      existing?: Binding
      binding: BindingInput
    }): Promise<Binding> => {
      if (input.existing)
        return result(
          await engine.PUT('/orchestrator/bindings/{bindingId}', {
            params: { path: { bindingId: input.existing.id } },
            body: input.binding,
          }),
        )
      return result(
        await engine.POST('/orchestrator/bindings', { body: input.binding }),
      )
    },
    onSuccess: () => afterBindingChange(client),
  })
}

export function useDeleteBinding() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (bindingId: string) =>
      succeeded(
        await engine.DELETE('/orchestrator/bindings/{bindingId}', {
          params: { path: { bindingId } },
        }),
      ),
    onSuccess: () => afterBindingChange(client),
  })
}

export function useSetBindingSchedule() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      binding: Binding
      schedule: BindingSchedule | null
    }) =>
      result(
        await engine.PUT('/orchestrator/bindings/{bindingId}/schedule', {
          params: { path: { bindingId: input.binding.id } },
          body: { schedule: input.schedule, version: input.binding.version },
        }),
      ),
    onSuccess: () => afterBindingChange(client),
  })
}

function afterPauseChange(client: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    client.invalidateQueries({ queryKey: engineKeys.pauses }),
    client.invalidateQueries({ queryKey: ['engine', 'flows'] }),
    client.invalidateQueries({ queryKey: ['engine', 'bindings'] }),
    client.invalidateQueries({ queryKey: ['engine', 'binding'] }),
    client.invalidateQueries({ queryKey: ['engine', 'distribution-flows'] }),
  ])
}

export interface PauseTarget {
  bindingIds?: string[]
  global?: boolean
}

// Pauses the bindings, and with `global` the whole engine, with one reason: all or none.
export function usePauseBindings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: PauseTarget & { reason?: string }) =>
      result(
        await engine.POST('/orchestrator/bindings/pause', {
          body: {
            ...(input.bindingIds ? { bindingIds: input.bindingIds } : {}),
            global: input.global ?? false,
            ...(input.reason ? { reason: input.reason } : {}),
          },
        }),
      ),
    onSuccess: () => afterPauseChange(client),
  })
}

export function useResumeBindings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: PauseTarget) =>
      succeeded(
        await engine.POST('/orchestrator/bindings/resume', {
          body: {
            ...(input.bindingIds ? { bindingIds: input.bindingIds } : {}),
            global: input.global ?? false,
          },
        }),
      ),
    onSuccess: () => afterPauseChange(client),
  })
}

// Gives one distribution a binding of its own that mirrors what applies to it now; the answer is
// the existing override when there is one.
export function useOverrideBinding() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      bindingId: string
      distributionId: string
    }): Promise<Binding> =>
      result(
        await engine.POST('/orchestrator/bindings/{bindingId}/override', {
          params: { path: { bindingId: input.bindingId } },
          body: { distributionId: input.distributionId },
        }),
      ),
    onSuccess: () => afterBindingChange(client),
  })
}

// A manual run of one flow for one distribution or dataset; `force` overrides a pause that covers it.
export function useRunFlow() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      flow: string
      distributionId?: string
      datasetId?: string
      force: boolean
    }) =>
      result(
        await engine.POST('/orchestrator/flow-runs', {
          body: {
            flow: input.flow,
            ...(input.distributionId
              ? { distributionId: input.distributionId }
              : {}),
            ...(input.datasetId ? { datasetId: input.datasetId } : {}),
            force: input.force,
          },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['engine', 'runs'] }),
        client.invalidateQueries({
          queryKey: ['engine', 'distribution-flows'],
        }),
      ]),
  })
}

// The registered builtin and go step types with their typed ports; they change with a release.
export function useStepTypes() {
  return useQuery({
    queryKey: engineKeys.stepTypes,
    queryFn: async ({ signal }) =>
      result(await engine.GET('/orchestrator/steps', { signal })),
    retry: retryRead,
    staleTime: 5 * 60_000,
  })
}

// Invalid YAML and invalid flows both answer 200 with problems; only a failed request throws.
export async function validateFlowText(
  content: string,
  signal?: AbortSignal,
): Promise<FlowValidation> {
  return result(
    await engine.POST('/orchestrator/flows/validate', {
      body: { content },
      signal,
    }),
  )
}

export interface SavedFlow {
  revision: FlowRevision
  // False when the YAML equals the newest revision and nothing was stored.
  stored: boolean
}

function afterFlowChange(
  client: ReturnType<typeof useQueryClient>,
  name: string,
) {
  return Promise.all([
    client.invalidateQueries({ queryKey: engineKeys.flows }),
    client.invalidateQueries({ queryKey: engineKeys.flow(name) }),
    client.invalidateQueries({ queryKey: engineKeys.revisions('flows', name) }),
    client.invalidateQueries({
      queryKey: ['engine', 'flows', 'revision', name],
    }),
    client.invalidateQueries({ queryKey: ['engine', 'distribution-flows'] }),
  ])
}

// The newest stored revision: the one a save must name as its base.
export async function latestFlowRevision(
  name: string,
): Promise<FlowRevision | undefined> {
  const page = result(
    await engine.GET('/orchestrator/flows/{flow}/revisions', {
      params: { path: { flow: name }, query: { pagesize: 1 } },
    }),
  )
  const newest = page.items[0]
  if (!newest) return undefined
  return result(
    await engine.GET('/orchestrator/flows/{flow}/revisions/{revision}', {
      params: { path: { flow: name, revision: newest.revision } },
    }),
  )
}

// Stores a new revision, creating the flow when the name is new. A failure carries the engine's
// problems: 422 lists the flow's problems with lines, 409 means the base revision is stale.
export function useSaveFlowRevision() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      name: string
      body: FlowRevisionInput
    }): Promise<SavedFlow> => {
      const response = await engine.POST(
        '/orchestrator/flows/{flow}/revisions',
        {
          params: { path: { flow: input.name } },
          body: input.body,
        },
      )
      return {
        revision: problemResult(response),
        stored: response.response.status === 201,
      }
    },
    onSuccess: (_, input) => afterFlowChange(client, input.name),
  })
}

// Activating an earlier revision is a rollback. A 422 lists the bindings it would invalidate;
// the same request with `force` activates anyway.
export function useActivateFlow() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      name: string
      revision: number
      message: string
      force?: boolean
    }) =>
      problemResult(
        await engine.POST('/orchestrator/flows/{flow}/activate', {
          params: { path: { flow: input.name } },
          body: {
            revision: input.revision,
            message: input.message,
            force: input.force ?? false,
          },
        }),
      ),
    onSuccess: (_, input) => afterFlowChange(client, input.name),
  })
}

// Switches a flow off: nothing new is scheduled, followed or started by hand until a person
// activates a revision again. Runs already queued or running finish.
export function useDeactivateFlow() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: { name: string; message: string }) =>
      problemResult(
        await engine.POST('/orchestrator/flows/{flow}/deactivate', {
          params: { path: { flow: input.name } },
          body: { message: input.message },
        }),
      ),
    onSuccess: (_, input) => afterFlowChange(client, input.name),
  })
}

function afterTestRun(client: ReturnType<typeof useQueryClient>) {
  return client.invalidateQueries({ queryKey: ['engine', 'runs'] })
}

// A flow revision or an unsaved draft run against one target; a dry run by default.
export function useCreateTestRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (body: TestRunRequest) =>
      problemResult(
        await engine.POST('/orchestrator/flow-runs/test', { body }),
      ),
    onSuccess: () => afterTestRun(client),
  })
}
