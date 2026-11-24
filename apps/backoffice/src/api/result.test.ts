import { describe, expect, it } from 'vitest'
import { ApiError, isPaused, result } from './result'

function failure(status: number, problem: unknown) {
  return { error: problem, response: new Response(null, { status }) }
}

function caught(status: number, problem: unknown) {
  try {
    result(failure(status, problem))
  } catch (error) {
    return error
  }
  throw new Error('expected a failure')
}

describe('problems', () => {
  it('keeps the kind and the pauses of a paused conflict', () => {
    const error = caught(409, {
      type: 'https://opendatahub.com/problems/paused',
      title: 'Conflict',
      detail: 'held by the pause flow:content',
      pauses: ['flow:content', 3],
    })
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe('paused')
    expect((error as ApiError).pauses).toEqual(['flow:content'])
    expect(isPaused(error)).toBe(true)
  })

  it('does not take another conflict for a pause', () => {
    for (const type of [
      'https://opendatahub.com/problems/run-active',
      'https://opendatahub.com/problems/conflict',
      undefined,
    ]) {
      const error = caught(409, { type, title: 'Conflict', detail: 'busy' })
      expect(isPaused(error)).toBe(false)
      expect((error as ApiError).pauses).toEqual([])
    }
  })

  it('needs the conflict status as well as the type', () => {
    const error = caught(500, {
      type: 'https://opendatahub.com/problems/paused',
    })
    expect(isPaused(error)).toBe(false)
  })
})
