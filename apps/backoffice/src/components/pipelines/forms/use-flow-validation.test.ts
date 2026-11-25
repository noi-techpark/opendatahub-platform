import { english } from '../../../../test/english.ts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef, type EffectScope } from 'vue'
import { loadFlow, type FlowDoc } from '../../../flowdoc/index.ts'
import type { FlowValidation } from '../../../composables/engine-types.ts'
import { flowText } from '../../../../test/forms.ts'
import { useFlowValidation, type Validate } from './use-flow-validation.ts'

const invalid: FlowValidation = {
  valid: false,
  problems: [
    {
      path: 'steps[1].with.records',
      line: 17,
      message: 'steps.fetch.outputs.rows is not an output of step fetch',
    },
    { path: 'steps', message: 'cycle: a -> b -> a' },
  ],
}

let scope: EffectScope

beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

function start(validate: Validate, delayMs = 300) {
  const flow = shallowRef<FlowDoc>(loadFlow(flowText))
  const state = scope.run(() =>
    useFlowValidation(flow, { validate, delayMs, t: english }),
  )!
  return { flow, state }
}

async function settle() {
  await vi.advanceTimersByTimeAsync(0)
  await nextTick()
}

describe('live validation', () => {
  it('validates the first text at once and maps the problems', async () => {
    const validate = vi.fn<Validate>().mockResolvedValue(invalid)
    const { state } = start(validate)
    expect(validate).toHaveBeenCalledTimes(1)
    expect(validate.mock.calls[0]![0]).toBe(flowText)
    await settle()
    expect(state.valid.value).toBe(false)
    expect(state.pending.value).toBe(false)
    expect(state.problems.value).toMatchObject([
      { stepId: 'schema', field: 'with.records', line: 17 },
      { stepId: null, scope: 'flow', field: 'steps' },
    ])
  })

  it('waits for the author to stop typing and sends the latest text once', async () => {
    const validate = vi
      .fn<Validate>()
      .mockResolvedValue({ valid: true, problems: [] })
    const { flow } = start(validate)
    await settle()
    validate.mockClear()
    flow.value = loadFlow(flowText + '# a\n')
    await vi.advanceTimersByTimeAsync(200)
    flow.value = loadFlow(flowText + '# ab\n')
    await vi.advanceTimersByTimeAsync(200)
    expect(validate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(150)
    expect(validate).toHaveBeenCalledTimes(1)
    expect(validate.mock.calls[0]![0]).toBe(flowText + '# ab\n')
  })

  it('drops the answer for older text when a newer request is out', async () => {
    const answers: ((value: FlowValidation) => void)[] = []
    const validate = vi.fn<Validate>(
      () => new Promise<FlowValidation>((resolve) => answers.push(resolve)),
    )
    const { flow, state } = start(validate)
    flow.value = loadFlow(flowText + '# newer\n')
    await vi.advanceTimersByTimeAsync(300)
    expect(answers).toHaveLength(2)
    answers[1]!({ valid: true, problems: [] })
    await settle()
    answers[0]!(invalid)
    await settle()
    expect(state.valid.value).toBe(true)
    expect(state.problems.value).toEqual([])
  })

  it('keeps the last problems while the next request runs and marks them stale', async () => {
    const validate = vi.fn<Validate>().mockResolvedValue(invalid)
    const { flow, state } = start(validate)
    await settle()
    flow.value = loadFlow(flowText + '# more\n')
    await nextTick()
    expect(state.problems.value).toHaveLength(2)
    expect(state.stale.value).toBe(true)
    expect(state.pending.value).toBe(true)
    await vi.advanceTimersByTimeAsync(300)
    expect(state.stale.value).toBe(false)
  })

  it('keeps the problems of the validated text on the steps they were found in', async () => {
    const validate = vi.fn<Validate>().mockResolvedValue({
      valid: false,
      problems: [invalid.problems[0]!],
    })
    const { flow, state } = start(validate)
    await settle()
    flow.value = loadFlow(flowText.replace('id: schema', 'id: shapes'))
    await nextTick()
    expect(state.problems.value[0]!.stepId).toBe('schema')
    expect(state.stale.value).toBe(true)
  })

  it('reports a failed request without losing the problems it has', async () => {
    const validate = vi
      .fn<Validate>()
      .mockResolvedValueOnce(invalid)
      .mockRejectedValueOnce(new Error('The engine is not reachable.'))
    const { flow, state } = start(validate)
    await settle()
    flow.value = loadFlow(flowText + '# x\n')
    await vi.advanceTimersByTimeAsync(300)
    expect(state.failure.value).toBe('Something went wrong.')
    expect(state.problems.value).toHaveLength(2)
    expect(state.pending.value).toBe(false)
  })

  it('aborts the request in flight when the text changes again', async () => {
    const signals: AbortSignal[] = []
    const validate = vi.fn<Validate>((_content, signal) => {
      signals.push(signal)
      return new Promise<FlowValidation>(() => {})
    })
    const { flow } = start(validate)
    flow.value = loadFlow(flowText + '# y\n')
    await vi.advanceTimersByTimeAsync(300)
    expect(signals[0]!.aborted).toBe(true)
    expect(signals[1]!.aborted).toBe(false)
  })

  it('does not call the engine while disabled', async () => {
    const validate = vi.fn<Validate>()
    const flow = shallowRef<FlowDoc>(loadFlow(flowText))
    scope.run(() =>
      useFlowValidation(flow, {
        validate,
        enabled: () => false,
        t: english,
      }),
    )
    await settle()
    expect(validate).not.toHaveBeenCalled()
  })
})
