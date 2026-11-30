import { IamError } from '@opendatahub/api'
import { describe, expect, it } from 'vitest'
import {
  isSessionFailure,
  loadFailureKey,
  loadFailureOf,
} from './load-failure.ts'

describe('loadFailureOf', () => {
  it('keeps the status and code of an answer IAM refused', () => {
    expect(
      loadFailureOf(new IamError(503, 'unavailable', 'IAM answered 503.')),
    ).toEqual({
      kind: 'http',
      status: 503,
      code: 'unavailable',
      detail: 'HTTP 503 unavailable: IAM answered 503.',
    })
  })

  it('calls a fetch that never got an answer a network failure', () => {
    expect(loadFailureOf(new TypeError('Failed to fetch'))).toEqual({
      kind: 'network',
      detail: 'Failed to fetch',
    })
  })

  it('calls an answer that is not JSON a parse failure', () => {
    expect(
      loadFailureOf(new SyntaxError('Unexpected token < in JSON')),
    ).toEqual({ kind: 'parse', detail: 'Unexpected token < in JSON' })
  })

  it('keeps the text of anything else', () => {
    expect(loadFailureOf(new Error('boom'))).toEqual({
      kind: 'unknown',
      detail: 'boom',
    })
    expect(loadFailureOf('plain')).toEqual({ kind: 'unknown', detail: 'plain' })
  })
})

describe('loadFailureKey', () => {
  it.each([
    [new IamError(401, 'unauthorized', 'x'), 'console.loadFailure.session'],
    [new IamError(403, 'forbidden', 'x'), 'console.loadFailure.forbidden'],
    [new IamError(502, 'error', 'x'), 'console.loadFailure.server'],
    [new IamError(400, 'error', 'x'), 'console.loadFailure.other'],
    [new TypeError('x'), 'console.loadFailure.network'],
    [new SyntaxError('x'), 'console.loadFailure.parse'],
    [new Error('x'), 'console.loadFailure.other'],
  ])('names the reason of %s', (error, key) => {
    expect(loadFailureKey(loadFailureOf(error))).toBe(key)
  })
})

describe('isSessionFailure', () => {
  it('is true only for a refusal with 401', () => {
    expect(isSessionFailure(loadFailureOf(new IamError(401, 'e', 'x')))).toBe(
      true,
    )
    expect(isSessionFailure(loadFailureOf(new IamError(403, 'e', 'x')))).toBe(
      false,
    )
    expect(isSessionFailure(loadFailureOf(new TypeError('x')))).toBe(false)
    expect(isSessionFailure(null)).toBe(false)
  })
})
