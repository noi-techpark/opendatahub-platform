import { describe, expect, it } from 'vitest'
import { loadFlow } from '../../../flowdoc/index.ts'
import { mapProblems, parsePath, problemsAt } from './problems.ts'
import { flowText } from '../../../../test/forms.ts'

const flow = loadFlow(flowText)
// 1-based line of the nth line that contains the text.
function lineOf(needle: string, skip = 0): number {
  const lines = flowText.split('\n')
  let seen = 0
  for (const [index, line] of lines.entries()) {
    if (line.includes(needle) && seen++ === skip) {
      return index + 1
    }
  }
  throw new Error(`no line with ${needle}`)
}

describe('problem paths', () => {
  it('splits keys and indexes', () => {
    expect(parsePath('steps[2].with.features')).toEqual([
      'steps',
      2,
      'with',
      'features',
    ])
    expect(parsePath('steps[0].when[1].field')).toEqual([
      'steps',
      0,
      'when',
      1,
      'field',
    ])
    expect(parsePath('steps')).toEqual(['steps'])
    expect(parsePath('')).toEqual([])
  })
})

describe('mapping problems to steps and fields', () => {
  it('names the step and the field inside it, and keeps the position the engine gave', () => {
    const [problem] = mapProblems(flow, [
      {
        path: 'steps[1].with.records',
        line: 31,
        column: 17,
        message: 'not an output',
      },
    ])
    expect(problem).toMatchObject({
      scope: 'step',
      stepId: 'schema',
      field: 'with.records',
      line: 31,
      column: 17,
    })
  })

  it('finds the line in the text when the engine gave none', () => {
    const [problem] = mapProblems(flow, [
      { path: 'steps[1].with.records', message: 'not an output' },
    ])
    expect(problem!.line).toBe(lineOf('records: ${steps.fetch'))
    expect(problem!.column).toBe(
      flowText.split('\n')[problem!.line! - 1]!.indexOf('${') + 1,
    )
  })

  it('falls back to the deepest part that exists, then to the step', () => {
    const [missingKey, missingStep] = mapProblems(flow, [
      { path: 'steps[1].with.nothing', message: 'unknown input' },
      { path: 'steps[1].retry.maxAttempts', message: 'must be at least 1' },
    ])
    expect(missingKey!.line).toBe(lineOf('records: ${steps.fetch'))
    expect(missingStep!.line).toBe(lineOf('- id: schema'))
  })

  it('attaches conditions with their position', () => {
    const [problem] = mapProblems(flow, [
      { path: 'steps[3].when[0].field', message: 'unknown field' },
    ])
    expect(problem).toMatchObject({
      stepId: 'write',
      field: 'when[0].field',
      line: lineOf('{field: distribution.nature'),
    })
  })

  it('treats params, concurrency and the cycle as problems of the flow', () => {
    const mapped = mapProblems(flow, [
      { path: 'params.pageSize.default', message: 'wrong type' },
      { path: 'concurrency.steps', message: 'too many' },
      { path: 'steps', message: 'cycle: tiles -> write -> tiles' },
    ])
    expect(mapped.map((item) => [item.scope, item.stepId, item.field])).toEqual(
      [
        ['flow', null, 'params.pageSize.default'],
        ['flow', null, 'concurrency.steps'],
        ['flow', null, 'steps'],
      ],
    )
    expect(mapped[0]!.line).toBe(lineOf('pageSize: {type: integer'))
  })

  it('has no line when nothing in the text matches', () => {
    const [problem] = mapProblems(flow, [
      { path: 'on', message: 'bad trigger' },
    ])
    expect(problem!.line).toBeNull()
    expect(problem!.column).toBeNull()
  })

  it('selects by step and field, including what sits below the field', () => {
    const mapped = mapProblems(flow, [
      { path: 'steps[3].when[0].field', message: 'a' },
      { path: 'steps[3].when[1]', message: 'b' },
      { path: 'steps[3].with.slice', message: 'c' },
      { path: 'steps[1].with.records', message: 'd' },
    ])
    expect(
      problemsAt(mapped, 'write', 'when').map((item) => item.message),
    ).toEqual(['a', 'b'])
    expect(
      problemsAt(mapped, 'write', 'when[0]').map((item) => item.message),
    ).toEqual(['a'])
    expect(
      problemsAt(mapped, 'write', 'with.slice').map((item) => item.message),
    ).toEqual(['c'])
    expect(problemsAt(mapped, 'write', '')).toHaveLength(3)
    expect(problemsAt(mapped, 'schema', 'with.re')).toEqual([])
  })
})
