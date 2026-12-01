import type { MessageKey } from '@opendatahub/i18n'
import type { TagTone } from 'opendatahub-vue-design'
import type { SortOrder } from '../../sort-order.ts'
import type {
  FlowQueue,
  QueueState,
} from '../../../composables/engine-types.ts'
import { defaultFilter } from '../../../composables/engine-filters.ts'
import { runsQuery } from '../../../views/pipelines/runs.url.ts'

export const queueSortKeys = [
  'flow',
  'running',
  'queued',
  'oldest',
  'state',
  'ended15',
  'ended60',
  'failed',
  'wait',
  'duration',
] as const

export type QueueSortKey = (typeof queueSortKeys)[number]

export interface QueueSort {
  key: QueueSortKey
  order: SortOrder
}

// From quiet to stuck, so a descending sort puts the queues that need a look first.
const stateRank: Record<QueueState, number> = {
  idle: 0,
  running: 1,
  full: 2,
  waiting: 3,
  backlog: 4,
}

export const queueStateKeys: Record<QueueState, MessageKey> = {
  idle: 'backoffice.pipelines.queues.state.idle',
  running: 'backoffice.pipelines.queues.state.running',
  full: 'backoffice.pipelines.queues.state.full',
  waiting: 'backoffice.pipelines.queues.state.waiting',
  backlog: 'backoffice.pipelines.queues.state.backlog',
}

export const queueStateTones: Record<QueueState, TagTone> = {
  idle: 'muted',
  running: 'success',
  full: 'outline',
  waiting: 'warning',
  backlog: 'danger',
}

// A figure the engine leaves out (nothing queued, nothing ended) sorts below every figure it gives.
const sortValue: Record<
  Exclude<QueueSortKey, 'flow'>,
  (queue: FlowQueue) => number
> = {
  running: (queue) => queue.running,
  queued: (queue) => queue.queued,
  oldest: (queue) => queue.oldestQueuedSeconds ?? -1,
  state: (queue) => stateRank[queue.state],
  ended15: (queue) => queue.endedLast15Minutes,
  ended60: (queue) => queue.endedLastHour,
  failed: (queue) => queue.failedLastHour,
  wait: (queue) => queue.averageWaitSeconds ?? -1,
  duration: (queue) => queue.averageDurationSeconds ?? -1,
}

/** A flow can hold two queues; its revisions tell them apart. */
export function queueKey(queue: FlowQueue) {
  return `${queue.flow}@${queue.revisions.join(',')}`
}

// Within a flow its current queue comes first, whichever way the column runs; equal figures keep
// the flows A to Z.
function currentFirst(a: FlowQueue, b: FlowQueue) {
  return Number(b.current) - Number(a.current)
}

function byFlow(a: FlowQueue, b: FlowQueue) {
  return a.flow.localeCompare(b.flow) || currentFirst(a, b)
}

export function sortQueues(queues: readonly FlowQueue[], sort: QueueSort) {
  const sign = sort.order === 'asc' ? 1 : -1
  if (sort.key === 'flow')
    return [...queues].sort(
      (a, b) => sign * a.flow.localeCompare(b.flow) || currentFirst(a, b),
    )
  const value = sortValue[sort.key]
  return [...queues].sort(
    (a, b) => sign * (value(a) - value(b)) || byFlow(a, b),
  )
}

export function backlogged(queues: readonly FlowQueue[]) {
  return queues.filter((queue) => queue.state === 'backlog')
}

/** Names read best A to Z; every figure reads best largest first. */
export function firstOrder(key: QueueSortKey): SortOrder {
  return key === 'flow' ? 'asc' : 'desc'
}

/** Clicking the sorted column turns it round; clicking another sorts by it in its first order. */
export function nextSort(current: QueueSort, key: QueueSortKey): QueueSort {
  if (current.key !== key) return { key, order: firstOrder(key) }
  return { key, order: current.order === 'asc' ? 'desc' : 'asc' }
}

/** How full the cap is, from 0 to 1; a queue without a cap has nothing to fill. */
export function capShare(queue: FlowQueue) {
  if (!queue.cap) return undefined
  return Math.min(1, queue.running / queue.cap)
}

/** The runs list showing the flow's queued and running runs. */
export function openRunsLink(flow: string) {
  return {
    path: '/catalog/pipelines/runs',
    query: runsQuery({
      ...defaultFilter(),
      flow,
      status: ['queued', 'running'],
    }),
  }
}
