import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/result.ts'
import type { FlowRun, Pause, StepRun } from '../../composables/engine-types.ts'
import { orchestratorExamples } from '../../../test/mocks/contract-examples.ts'
import {
  canRetryStep,
  defaultItem,
  defaultStep,
  elapsed,
  fileTarget,
  filterLogs,
  itemRows,
  nextTab,
  pauseGroups,
  pauseText,
  progressPercent,
  runActions,
  runOutcome,
  runProblemText,
  stepBadges,
  stepOutline,
  stepRunOf,
  traceLink,
  triggerText,
} from './engine.ts'

const failed = orchestratorExamples.listFlowRuns.items[0] as FlowRun
const viewer = (role: string) => role === 'pipeline-viewer'

describe('stepOutline', () => {
  it('indents a step under the longest chain it waits for', () => {
    const steps = ['fetch', 'geometry', 'write'].map((stepId) => ({
      stepId,
      status: 'succeeded' as const,
      attempts: 1,
    }))
    const outline = stepOutline(steps, {
      edges: [
        { from: 'fetch', to: 'geometry', via: 'records' },
        { from: 'geometry', to: 'write', via: 'features' },
        { from: 'fetch', to: 'write', via: 'records' },
      ],
    })
    expect(outline.map((row) => [row.stepId, row.depth])).toEqual([
      ['fetch', 0],
      ['geometry', 1],
      ['write', 2],
    ])
    expect(outline[2]!.after).toEqual([
      { stepId: 'geometry', via: 'features' },
      { stepId: 'fetch', via: 'records' },
    ])
  })

  it('keeps independent steps at the same level', () => {
    const steps = ['a', 'b'].map((stepId) => ({
      stepId,
      status: 'pending' as const,
      attempts: 0,
    }))
    expect(stepOutline(steps, { edges: [] }).map((row) => row.depth)).toEqual([
      0, 0,
    ])
  })
})

describe('runActions', () => {
  it('offers retry, dismiss and run again to an operator of a failed run', () => {
    const run = { ...failed, outputsExpired: false }
    expect(runActions(run, () => true)).toMatchObject({
      retry: true,
      dismiss: true,
      cancel: false,
      rerun: true,
    })
  })

  it('offers no retry on a test run, which another test run replaces', () => {
    const run = { ...failed, trigger: 'test' as const, outputsExpired: false }
    expect(runActions(run, () => true)).toMatchObject({
      retry: false,
      rerun: false,
      dismiss: true,
      retryNote: '',
      retryExpired: false,
    })
  })

  it('offers cancel only while a run is active', () => {
    const run = { ...failed, status: 'running' as const }
    expect(runActions(run, () => true)).toMatchObject({
      cancel: true,
      retry: false,
      dismiss: false,
      rerun: false,
    })
  })

  it('hides every action from a viewer', () => {
    const actions = runActions(failed, (role) => viewer(role))
    expect(actions).toMatchObject({
      retry: false,
      cancel: false,
      dismiss: false,
      rerun: false,
    })
  })

  it('still retries once the server says the outputs expired, and says every step runs again', () => {
    const run = {
      ...failed,
      outputsExpireAt: '2999-01-01T00:00:00Z',
      outputsExpired: true,
    }
    const actions = runActions(run, () => true)
    expect(actions.retry).toBe(true)
    expect(actions.retryNote).toContain('every step again')
    expect(actions.retryExpired).toBe(true)
    expect(actions.testRun).toBe(false)
  })

  it('does not read the browser clock to judge expiry', () => {
    const run = {
      ...failed,
      outputsExpireAt: '2000-01-01T00:00:00Z',
      outputsExpired: false,
    }
    expect(runActions(run, () => true).retry).toBe(true)
  })

  it('does not offer dismiss twice', () => {
    expect(runActions({ ...failed, dismissed: true }, () => true).dismiss).toBe(
      false,
    )
  })

  it('offers a test run to an author, never on a draft or an active run', () => {
    const author = () => true
    expect(runActions(failed, author).testRun).toBe(true)
    expect(runActions({ ...failed, draft: true }, author).testRun).toBe(false)
    expect(runActions({ ...failed, status: 'running' }, author).testRun).toBe(
      false,
    )
    expect(
      runActions(failed, (role) => role === 'pipeline-operator').testRun,
    ).toBe(false)
  })

  it('lets only steps that ran be retried from, never a finally step', () => {
    expect(
      canRetryStep({ stepId: 'a', status: 'succeeded', attempts: 1 }),
    ).toBe(true)
    expect(
      canRetryStep({ stepId: 'w', status: 'succeeded', attempts: 1 }, true),
    ).toBe(false)
    expect(
      canRetryStep({ stepId: 'a', status: 'succeeded', attempts: 0 }),
    ).toBe(true)
    expect(canRetryStep({ stepId: 'a', status: 'pending', attempts: 0 })).toBe(
      false,
    )
    expect(canRetryStep(undefined)).toBe(false)
  })
})

describe('trace links', () => {
  it('fill the trace and span placeholders', () => {
    const template =
      'https://grafana.example/explore?trace={traceId}&span={spanId}'
    expect(traceLink('abc', 'def', template)).toBe(
      'https://grafana.example/explore?trace=abc&span=def',
    )
    expect(traceLink('abc', undefined, template)).toBe(
      'https://grafana.example/explore?trace=abc&span=',
    )
  })

  it('are empty without a template', () => {
    expect(traceLink('abc', 'def', '')).toBe('')
  })
})

describe('small helpers', () => {
  it('formats elapsed time', () => {
    expect(elapsed('2026-11-22T12:00:00Z', '2026-11-22T12:00:41Z')).toBe('41 s')
    expect(elapsed('2026-11-22T12:00:00Z', '2026-11-22T12:03:10Z')).toBe(
      '3 min 10 s',
    )
    expect(elapsed(undefined, undefined)).toBe('')
  })

  it('computes progress, only when the total is known', () => {
    expect(progressPercent({ done: 320, total: 513, at: 'now' })).toBe(62)
    expect(progressPercent({ done: 3, at: 'now' })).toBeUndefined()
  })

  it('filters logs by level and step', () => {
    const entry = (seq: number, level: 'debug' | 'warn', stepId: string) => ({
      seq,
      at: 'now',
      runId: 'r',
      stepId,
      level,
      source: 'script' as const,
      message: 'm',
    })
    const entries = [
      entry(1, 'debug', 'a'),
      entry(2, 'warn', 'a'),
      entry(3, 'warn', 'b'),
    ]
    expect(
      filterLogs(entries, { level: 'info' }).map((item) => item.seq),
    ).toEqual([2, 3])
    expect(
      filterLogs(entries, { level: 'debug', stepId: 'a' }).map(
        (item) => item.seq,
      ),
    ).toEqual([1, 2])
  })

  it('finds the step a file input came from', () => {
    expect(
      fileTarget(
        {
          sampleURL:
            '/orchestrator/flow-runs/r/steps/fetch/files/records?sample=20',
        },
        { stepId: 'geometry', output: 'records' },
      ),
    ).toEqual({ stepId: 'fetch', output: 'records' })
    expect(fileTarget({}, { stepId: 'geometry', output: 'features' })).toEqual({
      stepId: 'geometry',
      output: 'features',
    })
  })

  it('keeps the side the link names, and the side of the section otherwise', () => {
    expect(
      fileTarget(
        {
          sampleURL:
            '/orchestrator/flow-runs/r/steps/clean/files/data?sample=20&item=2&side=input',
        },
        { stepId: 'clean', output: 'data' },
      ),
    ).toEqual({ stepId: 'clean', output: 'data', side: 'input', item: 2 })
    expect(
      fileTarget(
        {
          sampleURL:
            '/orchestrator/flow-runs/r/steps/fetch/files/data?sample=20',
        },
        { stepId: 'clean', output: 'data', side: 'input' },
      ),
    ).toEqual({ stepId: 'fetch', output: 'data' })
    expect(
      fileTarget({}, { stepId: 'clean', output: 'data', side: 'input' }),
    ).toEqual({ stepId: 'clean', output: 'data', side: 'input' })
  })

  it('wraps tab keys', () => {
    expect(nextTab('ArrowRight', 2, 3)).toBe(0)
    expect(nextTab('ArrowLeft', 0, 3)).toBe(2)
    expect(nextTab('Home', 1, 3)).toBe(0)
    expect(nextTab('End', 0, 3)).toBe(2)
    expect(nextTab('x', 0, 3)).toBe(-1)
  })

  it('selects the failed step first', () => {
    expect(defaultStep(failed)).toBe('write')
    expect(
      defaultStep({
        ...failed,
        failedStep: undefined,
        steps: [
          { stepId: 'a', status: 'succeeded', attempts: 1 },
          { stepId: 'b', status: 'running', attempts: 1 },
        ],
      }),
    ).toBe('b')
  })
})

describe('finally steps in the outline', () => {
  const steps = ['fetch', 'write', 'geometry'].map((stepId) => ({
    stepId,
    status: 'succeeded' as const,
    attempts: 1,
  }))
  const graph = {
    edges: [
      { from: 'fetch', to: 'geometry', via: 'records' },
      { from: 'fetch', to: 'write', via: 'records' },
    ],
  }

  it('closes the list with them, in the order they came', () => {
    const outline = stepOutline(steps, graph, new Set(['write']))
    expect(outline.map((row) => [row.stepId, row.finally])).toEqual([
      ['fetch', false],
      ['geometry', false],
      ['write', true],
    ])
  })

  it('keeps the run order when the flow marks none', () => {
    expect(stepOutline(steps, graph).map((row) => row.stepId)).toEqual([
      'fetch',
      'write',
      'geometry',
    ])
  })
})

describe('reused steps', () => {
  const row = (stepId: string, extra: Partial<StepRun> = {}): StepRun => ({
    stepId,
    kind: 'builtin',
    uses: 'fetch.crawl',
    status: 'succeeded',
    attempt: 1,
    maxAttempts: 3,
    finally: false,
    ...extra,
  })

  it('finds the one row of a step, attempt 0 with the link when reused', () => {
    const reused = row('fetch', {
      attempt: 0,
      reusedFrom: { runId: 'earlier', stepRunId: 'attempt-1' },
    })
    expect(stepRunOf([row('geometry'), reused], 'fetch')).toBe(reused)
    expect(stepRunOf([], 'fetch')).toBeUndefined()
  })

  it('has no step status partial', () => {
    expect(Object.keys(stepBadges)).not.toContain('partial')
  })
})

describe('runOutcome', () => {
  const finals = new Set(['write'])

  it.each([
    [{ status: 'queued' as const }, 'Not started'],
    [{ status: 'running' as const }, 'In progress'],
    [{ status: 'succeeded' as const }, 'Succeeded'],
    [
      { status: 'succeeded' as const, stoppedAtStep: 'fetch' },
      'Stopped early at fetch; nothing was written for the flow',
    ],
    [
      { status: 'failed' as const, failedStep: 'geometry' },
      'Failed at step geometry',
    ],
    [
      { status: 'failed' as const, failedStep: 'write' },
      'Failed in the finally step write',
    ],
    [{ status: 'cancelled' as const }, 'Cancelled; finally steps did not run'],
  ])('reads %j as %s', (fields, text) => {
    expect(runOutcome({ ...failed, ...fields }, finals).text).toBe(text)
  })
})

describe('triggers and conflicts', () => {
  it('names the trigger, with who asked', () => {
    expect(triggerText({ trigger: 'retry', requestedBy: 'bob' })).toBe(
      'Retry by bob',
    )
    expect(triggerText({ trigger: 'schedule' })).toBe('Schedule')
  })

  it('explains a newer run and keeps any other message', () => {
    const problem = (kind: string) =>
      new ApiError(409, 'server text', {
        type: `https://opendatahub.com/problems/${kind}`,
      })
    expect(runProblemText(problem('newer-run'))).toContain('Start a new run')
    expect(runProblemText(problem('run-active'))).toBe('server text')
    expect(runProblemText(new Error('boom'))).toBe('boom')
  })
})

describe('items of a forEach step', () => {
  const row = (
    item: number | undefined,
    status: StepRun['status'],
    stepId = 'feed',
  ) => ({ stepId, item, status }) as StepRun

  const rows = [
    row(2, 'running'),
    row(0, 'succeeded'),
    row(undefined, 'succeeded', 'discover'),
    row(1, 'failed'),
    row(3, 'skipped'),
  ]

  it('lists the rows of one step that have an item, in item order', () => {
    expect(itemRows(rows, 'feed').map((item) => item.item)).toEqual([
      0, 1, 2, 3,
    ])
    expect(itemRows(rows, 'discover')).toEqual([])
  })

  it('opens the failed item first, else a running one, else the first', () => {
    expect(defaultItem(itemRows(rows, 'feed'))).toBe(1)
    expect(defaultItem([row(0, 'succeeded'), row(1, 'running')])).toBe(1)
    expect(defaultItem([row(0, 'succeeded'), row(1, 'succeeded')])).toBe(0)
    expect(defaultItem([])).toBeUndefined()
  })

  it('finds the row of an item, and the first row without one', () => {
    expect(stepRunOf(rows, 'feed', 1)?.status).toBe('failed')
    expect(stepRunOf(rows, 'feed')?.item).toBe(2)
    expect(stepRunOf(rows, 'feed', 9)?.item).toBe(2)
  })

  it('narrows the logs to one item', () => {
    const entry = (seq: number, item?: number) => ({
      seq,
      at: 'now',
      runId: 'r',
      stepId: 'feed',
      level: 'info' as const,
      source: 'worker' as const,
      message: 'm',
      ...(item === undefined ? {} : { item }),
    })
    const entries = [entry(1, 0), entry(2, 1), entry(3)]
    expect(
      filterLogs(entries, { level: 'debug', stepId: 'feed', item: 1 }).map(
        (item) => item.seq,
      ),
    ).toEqual([2])
    expect(
      filterLogs(entries, { level: 'debug', stepId: 'feed' }).map(
        (item) => item.seq,
      ),
    ).toEqual([1, 2, 3])
  })
})

describe('pause groups', () => {
  const bindingPause = (id: string, flow: string, extra: Partial<Pause> = {}) =>
    ({
      key: `binding:${id}`,
      scope: 'binding',
      bindingId: id,
      flow,
      pausedBy: 'bob',
      pausedAt: '2026-11-22T11:00:00Z',
      reason: 'Outage',
      ...extra,
    }) as Pause
  const global = {
    key: 'global',
    scope: 'global',
    pausedBy: 'alice',
    pausedAt: '2026-11-22T10:00:00Z',
  } as Pause

  it('says what a pause holds', () => {
    expect(pauseText(global)).toBe('All pipeline runs are paused')
    expect(pauseText(bindingPause('rule.probe.any.any', 'probe'))).toBe(
      'probe · Every distribution is paused',
    )
  })

  it('keeps the global pause alone and groups the bindings of a flow paused together', () => {
    const groups = pauseGroups([
      global,
      bindingPause('rule.probe.any.any', 'probe'),
      bindingPause('distribution.probe.a.b', 'probe', {
        pausedAt: '2026-11-22T09:00:00Z',
      }),
      bindingPause('rule.content.x.any', 'content'),
      bindingPause('rule.probe.x.any', 'probe', { reason: 'Other' }),
    ])
    expect(groups.map((group) => group.text)).toEqual([
      'All pipeline runs are paused',
      '2 bindings of probe are paused',
      'content · Every distribution (x) is paused',
      'probe · Every distribution (x) is paused',
    ])
    expect(groups[0]!.target).toEqual({ global: true })
    expect(groups[1]!.target).toEqual({
      bindingIds: ['rule.probe.any.any', 'distribution.probe.a.b'],
    })
    expect(groups[1]!.pausedAt).toBe('2026-11-22T09:00:00Z')
    expect(groups[1]!.flow).toBe('probe')
  })
})
