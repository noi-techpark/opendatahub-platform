import { describe, expect, it } from 'vitest'
import { orchestratorExamples } from '../../../../test/mocks/contract-examples.ts'
import type { FlowQueue } from '../../../composables/engine-types.ts'
import {
  backlogged,
  capShare,
  nextSort,
  openRunsLink,
  queueKey,
  sortQueues,
} from './queues.ts'

const [probe, content] = orchestratorExamples.getEngineQueues
  .flows as FlowQueue[]

const idle: FlowQueue = {
  flow: 'gbfs',
  current: true,
  revisions: [2],
  running: 0,
  queued: 0,
  state: 'idle',
  endedLast15Minutes: 0,
  endedLastHour: 0,
  failedLastHour: 0,
}

const olderProbe: FlowQueue = {
  ...probe!,
  current: false,
  cap: 6,
  revisions: [2],
  queued: 5,
  state: 'waiting',
}

const flows = [content!, idle, probe!, olderProbe]
const names = (queues: FlowQueue[]) => queues.map(queueKey)

describe('sorting the run queues', () => {
  it('puts the longest queue first by default', () => {
    expect(names(sortQueues(flows, { key: 'queued', order: 'desc' }))).toEqual([
      'probe@3',
      'probe@2',
      'content@7',
      'gbfs@2',
    ])
  })

  it('sorts names A to Z with the current queue of a flow first', () => {
    expect(names(sortQueues(flows, { key: 'flow', order: 'asc' }))).toEqual([
      'content@7',
      'gbfs@2',
      'probe@3',
      'probe@2',
    ])
  })

  it("keeps a flow's current queue first when the names run Z to A", () => {
    expect(names(sortQueues(flows, { key: 'flow', order: 'desc' }))).toEqual([
      'probe@3',
      'probe@2',
      'gbfs@2',
      'content@7',
    ])
  })

  it('sorts a figure the engine leaves out below every figure it gives', () => {
    expect(names(sortQueues(flows, { key: 'oldest', order: 'desc' }))).toEqual([
      'probe@3',
      'probe@2',
      'content@7',
      'gbfs@2',
    ])
    expect(names(sortQueues(flows, { key: 'wait', order: 'asc' }))).toEqual([
      'gbfs@2',
      'content@7',
      'probe@3',
      'probe@2',
    ])
  })

  it('ranks the states from idle to backlog', () => {
    expect(names(sortQueues(flows, { key: 'state', order: 'desc' }))).toEqual([
      'probe@3',
      'probe@2',
      'content@7',
      'gbfs@2',
    ])
  })

  it('turns the sorted column round and starts another in its first order', () => {
    const byQueued = { key: 'queued', order: 'desc' } as const
    expect(nextSort(byQueued, 'queued')).toEqual({
      key: 'queued',
      order: 'asc',
    })
    expect(nextSort(byQueued, 'flow')).toEqual({ key: 'flow', order: 'asc' })
    expect(nextSort(byQueued, 'failed')).toEqual({
      key: 'failed',
      order: 'desc',
    })
  })
})

describe('the run queues', () => {
  it('keeps only the queues in backlog', () => {
    expect(names(backlogged(flows))).toEqual(['probe@3'])
  })

  it('fills the cap bar by the running runs, and has none without a cap', () => {
    expect(capShare(probe!)).toBe(1)
    expect(capShare(content!)).toBe(0.25)
    expect(capShare(idle)).toBeUndefined()
  })

  it('links to the queued and running runs of the flow', () => {
    expect(openRunsLink('probe')).toEqual({
      path: '/catalog/pipelines/runs',
      query: { status: 'queued,running', flow: 'probe' },
    })
  })
})
