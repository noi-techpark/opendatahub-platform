import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/result.ts'
import { problemResult, problemsOf, ProblemError } from './engine-problems.ts'

function failure(status: number, error: unknown) {
  return { error, response: new Response(null, { status }) }
}

describe('problemResult', () => {
  it('returns the data of a success', () => {
    expect(
      problemResult({ data: { ok: 1 }, response: new Response(null) }),
    ).toEqual({ ok: 1 })
  })

  it('keeps the listed problems on the error', () => {
    const problems = [
      { path: 'content', line: 3, column: 2, message: "expected ':'" },
    ]
    try {
      problemResult(
        failure(422, {
          type: 'https://opendatahub.com/problems/invalid-script',
          detail: '1 problem',
          problems,
        }),
      )
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ProblemError)
      expect(error).toBeInstanceOf(ApiError)
      expect((error as ApiError).status).toBe(422)
      expect((error as ApiError).kind).toBe('invalid-script')
      expect((error as Error).message).toBe('1 problem')
      expect(problemsOf(error)).toEqual(problems)
    }
  })

  it('drops entries that are not problems and tolerates a missing list', () => {
    try {
      problemResult(failure(422, { problems: [{ nope: true }, 3] }))
    } catch (error) {
      expect(problemsOf(error)).toEqual([])
    }
    try {
      problemResult(failure(409, { title: 'Conflict' }))
    } catch (error) {
      expect((error as Error).message).toBe('Conflict')
      expect(problemsOf(error)).toEqual([])
    }
    expect(problemsOf(new Error('x'))).toEqual([])
  })
})
