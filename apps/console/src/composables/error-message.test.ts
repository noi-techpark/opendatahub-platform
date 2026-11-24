import { IamError } from '@opendatahub/api'
import { describe, expect, it } from 'vitest'
import { iamErrorKey } from './error-message.ts'

const fallback = 'console.tokenForm.errors.failed'

describe('iamErrorKey', () => {
  it.each([
    ['name_taken', 409, 'console.tokenForm.errors.nameTaken'],
    ['invalid_name', 400, 'console.tokenForm.errors.nameInvalid'],
    ['invalid_grants', 400, 'console.tokenForm.errors.invalidGrants'],
    ['too_many_tokens', 409, 'console.tokenForm.errors.tooMany'],
  ])('maps the IAM code %s', (code, status, key) => {
    expect(
      iamErrorKey(new IamError(status, code, 'English text'), fallback),
    ).toBe(key)
  })

  it.each([
    [401, 'common.errors.unauthorized'],
    [403, 'common.errors.forbidden'],
    [502, 'common.errors.server'],
    [400, fallback],
  ])('maps the status %i of an unknown code', (status, key) => {
    expect(iamErrorKey(new IamError(status, 'other', 'x'), fallback)).toBe(key)
  })

  it('reports a failure that never reached IAM as a network error', () => {
    expect(iamErrorKey(new TypeError('Failed to fetch'), fallback)).toBe(
      'common.errors.network',
    )
  })
})
