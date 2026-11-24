import type { MessageKey } from '@opendatahub/i18n'
import type { StatusTone } from '@odh/design-system'
import { ApiError } from '../../api/result.ts'
import { errorText } from '../../api/error-text.ts'
import { config } from '../../session.ts'
import type { Badge } from '../../catalog/badge.ts'
import type {
  FlowRun,
  FlowRunStatus,
  FlowRunTrigger,
  LogEntry,
  LogLevel,
  Pause,
  StepError,
  StepGraph,
  StepProgress,
  StepRun,
  StepRunSummary,
  StepStatus,
} from '../../composables/engine-types.ts'
import type { Role } from '../../access/roles.ts'
import {
  parseStreamError,
  type StreamState,
} from '../../composables/use-run-stream.ts'
import { idWords } from './bindings/bindings.ts'

export const runBadges: Record<FlowRunStatus, Badge> = {
  queued: { label: 'Queued', tone: 'white' },
  running: { label: 'Running', tone: 'blue' },
  succeeded: { label: 'Succeeded', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'yellow' },
}

export const stepBadges: Record<StepStatus, Badge> = {
  pending: { label: 'Pending', tone: 'white' },
  queued: { label: 'Queued', tone: 'white' },
  running: { label: 'Running', tone: 'blue' },
  waiting: { label: 'Waiting to retry', tone: 'yellow' },
  succeeded: { label: 'Succeeded', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
  skipped: { label: 'Skipped', tone: 'white' },
  cancelled: { label: 'Cancelled', tone: 'yellow' },
}

type Translate = (key: MessageKey, values?: Record<string, unknown>) => string

const area = 'backoffice.pipelines'

export const runStatusKeys: Record<FlowRunStatus, MessageKey> = {
  queued: `${area}.status.run.queued`,
  running: `${area}.status.run.running`,
  succeeded: `${area}.status.run.succeeded`,
  failed: `${area}.status.run.failed`,
  cancelled: `${area}.status.run.cancelled`,
}

export const runStatusTones: Record<FlowRunStatus, StatusTone> = {
  queued: 'muted',
  running: 'muted',
  succeeded: 'success',
  failed: 'danger',
  cancelled: 'warning',
}

export const stepStatusKeys: Record<StepStatus, MessageKey> = {
  pending: `${area}.status.step.pending`,
  queued: `${area}.status.step.queued`,
  running: `${area}.status.step.running`,
  waiting: `${area}.status.step.waiting`,
  succeeded: `${area}.status.step.succeeded`,
  failed: `${area}.status.step.failed`,
  skipped: `${area}.status.step.skipped`,
  cancelled: `${area}.status.step.cancelled`,
}

export const stepStatusTones: Record<StepStatus, StatusTone> = {
  pending: 'muted',
  queued: 'muted',
  running: 'muted',
  waiting: 'warning',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'muted',
  cancelled: 'warning',
}

export const triggerKeys: Record<FlowRunTrigger, MessageKey> = {
  schedule: `${area}.trigger.schedule`,
  'after-run': `${area}.trigger.after-run`,
  manual: `${area}.trigger.manual`,
  retry: `${area}.trigger.retry`,
  test: `${area}.trigger.test`,
}

export const errorKindKeys: Record<StepError['kind'], MessageKey> = {
  exception: `${area}.errors.kind.exception`,
  retryable: `${area}.errors.kind.retryable`,
  fatal: `${area}.errors.kind.fatal`,
  timeout: `${area}.errors.kind.timeout`,
  'memory-limit': `${area}.errors.kind.memory-limit`,
  'cpu-limit': `${area}.errors.kind.cpu-limit`,
  'process-limit': `${area}.errors.kind.process-limit`,
  'output-limit': `${area}.errors.kind.output-limit`,
  cancelled: `${area}.errors.kind.cancelled`,
  'worker-lost': `${area}.errors.kind.worker-lost`,
  'invalid-output': `${area}.errors.kind.invalid-output`,
}

export function runActive(run: Pick<FlowRun, 'status'> | undefined) {
  return run?.status === 'queued' || run?.status === 'running'
}

export function runTarget(run: FlowRun) {
  if (run.distributionId)
    return {
      label: run.distributionId,
      to: `/catalog/distributions/${encodeURIComponent(run.distributionId)}`,
    }
  if (run.datasetId)
    return {
      label: run.datasetId,
      to: `/catalog/datasets/${encodeURIComponent(run.datasetId)}`,
    }
  return { label: 'The catalog', to: '' }
}

export interface RunActions {
  retry: boolean
  cancel: boolean
  dismiss: boolean
  rerun: boolean
  testRun: boolean
  retryNote: string
  retryExpired: boolean
}

// What the signed-in roles may do with a run; the server decides again. Test runs are never
// retried: another test run with `reuseFrom` replaces them.
export function runActions(
  run: FlowRun,
  can: (role: Role) => boolean,
): RunActions {
  const operator = can('pipeline-operator')
  const ended = run.status === 'failed' || run.status === 'cancelled'
  const test = run.trigger === 'test'
  return {
    retry: operator && ended && !test,
    cancel: operator && runActive(run),
    dismiss: operator && ended && !run.dismissed,
    rerun: operator && !runActive(run) && !test,
    testRun:
      can('pipeline-author') &&
      !runActive(run) &&
      !run.outputsExpired &&
      !run.draft,
    retryNote:
      operator && ended && !test && run.outputsExpired
        ? 'The step outputs of this run expired, so a retry runs every step again.'
        : '',
    retryExpired: Boolean(operator && ended && !test && run.outputsExpired),
  }
}

export const triggerLabels: Record<FlowRunTrigger, string> = {
  schedule: 'Schedule',
  'after-run': 'After another run',
  manual: 'Manual',
  retry: 'Retry',
  test: 'Test run',
}

export function triggerText(run: Pick<FlowRun, 'trigger' | 'requestedBy'>) {
  const label = triggerLabels[run.trigger]
  return run.requestedBy ? `${label} by ${run.requestedBy}` : label
}

export function shortId(id: string) {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id
}

export function runLink(id: string) {
  return `/catalog/pipelines/runs/${encodeURIComponent(id)}`
}

// A conflict the person can act on gets its own wording; any other error keeps the server's.
export function runProblemText(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    if (error.kind === 'newer-run')
      return 'A newer run of this flow for the same target exists, so reusing this run would write older data over newer. Start a new run instead.'
  }
  return (error as Error).message
}

export interface RunOutcome {
  tone: 'green' | 'red' | 'yellow' | 'blue' | 'white'
  text: string
}

// How the run ended, from what the run record carries. `finally` steps run after the others on
// every outcome except a cancel, so a failed `finally` step fails a run whose steps succeeded.
export function runOutcome(
  run: FlowRun,
  finallySteps: ReadonlySet<string> = new Set(),
): RunOutcome {
  if (run.status === 'queued') return { tone: 'white', text: 'Not started' }
  if (run.status === 'running') return { tone: 'blue', text: 'In progress' }
  if (run.status === 'cancelled')
    return { tone: 'yellow', text: 'Cancelled; finally steps did not run' }
  if (run.status === 'failed') {
    const step = run.failedStep
    if (step && finallySteps.has(step))
      return { tone: 'red', text: `Failed in the finally step ${step}` }
    return {
      tone: 'red',
      text: step ? `Failed at step ${step}` : 'Failed',
    }
  }
  if (run.stoppedAtStep)
    return {
      tone: 'green',
      text: `Stopped early at ${run.stoppedAtStep}; nothing was written for the flow`,
    }
  return { tone: 'green', text: 'Succeeded' }
}

export function stepsSummary(run: FlowRun) {
  const done = run.steps.filter((step) =>
    ['succeeded', 'skipped'].includes(step.status),
  ).length
  return `${done} of ${run.steps.length} steps done`
}

// A `finally` step runs again on every retry, so asking to retry from it means nothing.
export function canRetryStep(
  summary: StepRunSummary | undefined,
  finallyStep = false,
) {
  if (!summary || finallyStep) return false
  return ['succeeded', 'failed', 'cancelled'].includes(summary.status)
}

export function elapsed(
  start: string | undefined,
  end: string | undefined,
  now = Date.now(),
) {
  if (!start) return ''
  const from = Date.parse(start)
  const to = end ? Date.parse(end) : now
  if (Number.isNaN(from) || Number.isNaN(to)) return ''
  const seconds = Math.max(0, Math.round((to - from) / 1000))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60)
    return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`
}

export function progressPercent(progress: StepProgress | undefined) {
  if (!progress?.total) return undefined
  return Math.min(100, Math.round((progress.done / progress.total) * 100))
}

export interface OutlineStep {
  stepId: string
  depth: number
  finally: boolean
  after: { stepId: string; via?: string }[]
  summary: StepRunSummary
}

// Steps arrive in topological order; the indent is the longest dependency chain above a step.
// `finally` steps run in a second phase, so they close the list in the order they came.
export function stepOutline(
  steps: StepRunSummary[],
  graph: StepGraph | undefined,
  finallySteps: ReadonlySet<string> = new Set(),
): OutlineStep[] {
  const edges = graph?.edges ?? []
  const depths = new Map<string, number>()
  const rows = steps.map((summary) => {
    const incoming = edges.filter((edge) => edge.to === summary.stepId)
    const depth = incoming.reduce(
      (deepest, edge) => Math.max(deepest, (depths.get(edge.from) ?? 0) + 1),
      0,
    )
    depths.set(summary.stepId, depth)
    return {
      stepId: summary.stepId,
      depth,
      finally: finallySteps.has(summary.stepId),
      after: incoming.map((edge) => ({
        stepId: edge.from,
        ...(edge.via ? { via: edge.via } : {}),
      })),
      summary,
    }
  })
  return [
    ...rows.filter((row) => !row.finally),
    ...rows.filter((row) => row.finally),
  ]
}

// The row of a step; for a forEach step, the row of the entry asked for, else the first.
export function stepRunOf(stepRuns: StepRun[], stepId: string, item?: number) {
  const rows = stepRuns.filter((row) => row.stepId === stepId)
  if (item === undefined) return rows[0]
  return rows.find((row) => row.item === item) ?? rows[0]
}

// The rows of a forEach step's entries, in entry order.
export function itemRows(stepRuns: StepRun[], stepId: string) {
  return stepRuns
    .filter((row) => row.stepId === stepId && row.item !== undefined)
    .sort((a, b) => (a.item ?? 0) - (b.item ?? 0))
}

// "5 items: 3 succeeded, 1 failed, 1 skipped", the statuses in the order a person looks for them.
const itemStatusOrder: StepStatus[] = [
  'failed',
  'running',
  'queued',
  'waiting',
  'pending',
  'succeeded',
  'skipped',
  'cancelled',
]

// The entry to open first: the first that failed, else one that runs, else the first.
export function defaultItem(rows: Pick<StepRun, 'item' | 'status'>[]) {
  const pick = (status: StepStatus) =>
    rows.find((row) => row.status === status)?.item
  return pick('failed') ?? pick('running') ?? rows[0]?.item
}

export function traceLink(
  traceId: string,
  spanId?: string,
  template = config.traceUrlTemplate ?? '',
) {
  if (!template || !traceId) return ''
  return template
    .replaceAll('{traceId}', encodeURIComponent(traceId))
    .replaceAll('{spanId}', encodeURIComponent(spanId ?? ''))
}

export function pauseText(pause: Pause) {
  return pause.scope === 'global'
    ? 'All pipeline runs are paused'
    : `${pause.flow ?? 'Flow'} · ${idWords(pause.bindingId ?? '')} is paused`
}

export interface PauseGroup {
  key: string
  pauses: Pause[]
  text: string
  pausedBy: string
  pausedAt: string
  reason?: string
  // What resuming the group lifts.
  target: { global?: boolean; bindingIds?: string[] }
  // The flow, for the link to its paused bindings.
  flow?: string
}

// The pauses as a banner lists them: `global` alone, and the bindings of one flow paused together
// by one person for one reason as one line, so pausing a flow does not print one line per binding.
export function pauseGroups(pauses: Pause[]): PauseGroup[] {
  const groups: PauseGroup[] = []
  for (const pause of pauses) {
    if (pause.scope === 'global') {
      groups.push({
        key: pause.key,
        pauses: [pause],
        text: pauseText(pause),
        pausedBy: pause.pausedBy,
        pausedAt: pause.pausedAt,
        ...(pause.reason ? { reason: pause.reason } : {}),
        target: { global: true },
      })
      continue
    }
    const key = `${pause.flow}|${pause.pausedBy}|${pause.reason ?? ''}`
    const found = groups.find((group) => group.key === key)
    if (found) {
      found.pauses.push(pause)
      found.target.bindingIds!.push(pause.bindingId!)
      found.text = `${found.pauses.length} bindings of ${pause.flow} are paused`
      if (pause.pausedAt < found.pausedAt) found.pausedAt = pause.pausedAt
      continue
    }
    groups.push({
      key,
      pauses: [pause],
      text: pauseText(pause),
      pausedBy: pause.pausedBy,
      pausedAt: pause.pausedAt,
      ...(pause.reason ? { reason: pause.reason } : {}),
      target: { bindingIds: [pause.bindingId!] },
      ...(pause.flow ? { flow: pause.flow } : {}),
    })
  }
  return groups
}

export const logLevels: LogLevel[] = ['debug', 'info', 'warn', 'error']

export function filterLogs(
  entries: LogEntry[],
  filter: { stepId?: string; item?: number; level: LogLevel },
) {
  const minimum = logLevels.indexOf(filter.level)
  return entries.filter(
    (entry) =>
      logLevels.indexOf(entry.level) >= minimum &&
      (!filter.stepId || entry.stepId === filter.stepId) &&
      (filter.item === undefined || entry.item === filter.item),
  )
}

export function logTime(value: string) {
  return value.slice(11, 23)
}

export type FileSide = 'input' | 'output'

export interface FileTarget {
  stepId: string
  output: string
  side?: FileSide
  // The entry of a forEach step the file belongs to.
  item?: number
}

// A file input is an upstream output: its sample URL names the step, the output and, for an
// input of the step itself, the side. Without a sample URL the file is the step's own, on the
// side of the section it is listed in.
export function fileTarget(
  file: { sampleURL?: string },
  fallback: FileTarget,
): FileTarget {
  const url = file.sampleURL ?? ''
  const match = /\/steps\/([^/]+)\/files\/([^/?]+)(?:\?(.*))?/.exec(url)
  if (!match) return fallback
  const query = new URLSearchParams(match[3] ?? '')
  const side = query.get('side')
  const item = Number(query.get('item'))
  return {
    stepId: decodeURIComponent(match[1]!),
    output: decodeURIComponent(match[2]!),
    ...(side === 'input' || side === 'output' ? { side } : {}),
    ...(query.get('item') !== null && Number.isInteger(item) && item >= 0
      ? { item }
      : {}),
  }
}

// Arrow keys wrap, Home and End jump; -1 for a key that does not move the selection.
export function nextTab(key: string, index: number, count: number) {
  if (key === 'ArrowRight') return (index + 1) % count
  if (key === 'ArrowLeft') return (index - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return -1
}

export function defaultStep(run: FlowRun) {
  const pick = (status: StepStatus) =>
    run.steps.find((step) => step.status === status)?.stepId
  return (
    run.failedStep ??
    pick('failed') ??
    pick('running') ??
    pick('waiting') ??
    run.steps[0]?.stepId ??
    ''
  )
}

export function runTargetOf(run: FlowRun, t: Translate) {
  const target = runTarget(run)
  return target.to ? target : { ...target, label: t(`${area}.runs.catalog`) }
}

export function triggerLabel(
  run: Pick<FlowRun, 'trigger' | 'requestedBy'>,
  t: Translate,
) {
  const label = t(triggerKeys[run.trigger])
  return run.requestedBy
    ? t(`${area}.runs.triggerBy`, { trigger: label, user: run.requestedBy })
    : label
}

export function runOutcomeText(
  run: FlowRun,
  t: Translate,
  finallySteps: ReadonlySet<string> = new Set(),
): RunOutcome {
  const outcome = runOutcome(run, finallySteps)
  const step = run.failedStep ?? ''
  if (run.status === 'queued')
    return { ...outcome, text: t(`${area}.runs.outcome.notStarted`) }
  if (run.status === 'running')
    return { ...outcome, text: t(`${area}.runs.outcome.inProgress`) }
  if (run.status === 'cancelled')
    return { ...outcome, text: t(`${area}.runs.outcome.cancelled`) }
  if (run.status === 'failed') {
    if (step && finallySteps.has(step))
      return {
        ...outcome,
        text: t(`${area}.runs.outcome.failedFinally`, { step }),
      }
    return {
      ...outcome,
      text: step
        ? t(`${area}.runs.outcome.failedAt`, { step })
        : t(`${area}.runs.outcome.failed`),
    }
  }
  if (run.stoppedAtStep)
    return {
      ...outcome,
      text: t(`${area}.runs.outcome.stoppedEarly`, { step: run.stoppedAtStep }),
    }
  return { ...outcome, text: t(`${area}.runs.outcome.succeeded`) }
}

export function stepsDoneText(run: FlowRun, t: Translate) {
  const done = run.steps.filter((step) =>
    ['succeeded', 'skipped'].includes(step.status),
  ).length
  return t(`${area}.runs.stepsDone`, { done, total: run.steps.length })
}

const itemStatusKeys: Record<StepStatus, MessageKey> = {
  pending: `${area}.steps.items.pending`,
  queued: `${area}.steps.items.queued`,
  running: `${area}.steps.items.running`,
  waiting: `${area}.steps.items.waiting`,
  succeeded: `${area}.steps.items.succeeded`,
  failed: `${area}.steps.items.failed`,
  skipped: `${area}.steps.items.skipped`,
  cancelled: `${area}.steps.items.cancelled`,
}

export function itemsSummary(rows: Pick<StepRun, 'status'>[], t: Translate) {
  const counts = itemStatusOrder
    .map((status) => ({
      status,
      count: rows.filter((row) => row.status === status).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) => t(itemStatusKeys[status], { count }))
  const noun = t(
    rows.length === 1 ? `${area}.steps.items.one` : `${area}.steps.items.other`,
    { count: rows.length },
  )
  return counts.length ? `${noun}: ${counts.join(', ')}` : noun
}

export function progressLabel(progress: StepProgress, t: Translate) {
  const message = progress.message ?? ''
  const text =
    progress.total === undefined
      ? t(`${area}.steps.progressDone`, { done: progress.done, message })
      : t(`${area}.steps.progressTotal`, {
          done: progress.done,
          total: progress.total,
          message,
        })
  return text.trim()
}

export function streamLabel(state: StreamState, error: string, t: Translate) {
  if (state === 'live') return t(`${area}.steps.stream.live`)
  if (state === 'connecting') return t(`${area}.steps.stream.connecting`)
  if (state === 'ended') return t(`${area}.steps.stream.ended`)
  if (state !== 'reconnecting' && state !== 'failed') return ''
  const detail = streamErrorText(error, t)
  if (state === 'reconnecting')
    return detail
      ? t(`${area}.steps.stream.reconnectingWith`, { error: detail })
      : t(`${area}.steps.stream.reconnecting`)
  return detail || t(`${area}.steps.stream.unavailable`)
}

function streamErrorText(error: string, t: Translate) {
  const problem = parseStreamError(error)
  if (problem.kind === 'refused')
    return t(`${area}.steps.stream.refused`, { status: problem.status })
  if (problem.kind === 'answered')
    return t(`${area}.steps.stream.answered`, { status: problem.status })
  if (problem.kind === 'quiet') return t(`${area}.steps.stream.quiet`)
  return problem.message
}

// A conflict the person can act on gets its own wording; any other error keeps the server's.
export function runProblemMessage(error: unknown, t: Translate) {
  if (error instanceof ApiError && error.status === 409) {
    if (error.kind === 'newer-run') return t(`${area}.runs.detail.newerRun`)
  }
  return errorText(error, t)
}

// "the pause on all pipelines", from the key of the pause: `global`, `flow:<name>` or
// `binding:<id>`, or from the id of a paused binding.
export function heldByText(pausedBy: string, t: Translate) {
  if (pausedBy === 'global') return t(`${area}.runs.detail.pauseGlobal`)
  if (pausedBy.startsWith('flow:'))
    return t(`${area}.runs.detail.pauseFlow`, { flow: pausedBy.slice(5) })
  return t(`${area}.runs.detail.pauseBinding`, {
    binding: pausedBy.replace(/^binding:/, ''),
  })
}
