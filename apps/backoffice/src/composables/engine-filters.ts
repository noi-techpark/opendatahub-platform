import type { MessageKey } from '@opendatahub/i18n'
import type { FlowRun, FlowRunStatus, FlowRunTrigger } from './engine-types.ts'

export type SincePreset = 'any' | '1h' | '24h' | '7d'

export interface RunListFilter {
  flow: string
  distributionId: string
  datasetId: string
  trigger: FlowRunTrigger | ''
  status: FlowRunStatus[]
  hideDismissed: boolean
  since: SincePreset
}

export const runStatuses: FlowRunStatus[] = [
  'failed',
  'running',
  'queued',
  'succeeded',
  'cancelled',
]

export const runTriggers: FlowRunTrigger[] = [
  'schedule',
  'after-run',
  'manual',
  'retry',
  'test',
]

export const sincePresets: { value: SincePreset; label: MessageKey }[] = [
  { value: 'any', label: 'backoffice.pipelines.runs.since.any' },
  { value: '1h', label: 'backoffice.pipelines.runs.since.1h' },
  { value: '24h', label: 'backoffice.pipelines.runs.since.24h' },
  { value: '7d', label: 'backoffice.pipelines.runs.since.7d' },
]

const windows: Record<SincePreset, number> = {
  any: 0,
  '1h': 3_600_000,
  '24h': 86_400_000,
  '7d': 604_800_000,
}

// Failed runs nobody has dismissed yet: what needs a person's attention.
export function defaultFilter(): RunListFilter {
  return {
    flow: '',
    distributionId: '',
    datasetId: '',
    trigger: '',
    status: ['failed'],
    hideDismissed: true,
    since: 'any',
  }
}

export function sinceCutoff(since: SincePreset, now = Date.now()) {
  return windows[since] ? now - windows[since] : 0
}

export function inWindow(run: FlowRun, cutoff: number) {
  return cutoff === 0 || Date.parse(run.queuedAt) >= cutoff
}

export function isDefaultFilter(filter: RunListFilter) {
  return JSON.stringify(filter) === JSON.stringify(defaultFilter())
}
