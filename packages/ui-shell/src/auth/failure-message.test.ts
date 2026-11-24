import type { AuthFailureCode } from '@opendatahub/auth'
import { messages } from '@opendatahub/i18n'
import { describe, expect, it } from 'vitest'
import { failureMessage } from './failure-message.ts'

const t = (key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key

const codes: AuthFailureCode[] = [
  'answer-mismatch',
  'refused',
  'unreachable',
  'ended',
  'popup-blocked',
  'storage-blocked',
  'window-closed',
  'unexpected',
]

describe('failureMessage', () => {
  it('names a message of the auth area for every code', () => {
    const errors = Object.keys(messages.en.auth.errors)
    for (const code of codes) {
      const key = failureMessage({ code }, t).replace('auth.errors.', '')
      expect(errors).toContain(key)
    }
  })

  it('shows what Keycloak said when it refused with a description', () => {
    expect(
      failureMessage({ code: 'refused', detail: 'Account disabled' }, t),
    ).toBe('auth.errors.refusedDetail {"detail":"Account disabled"}')
  })

  it('never shows the detail of an unexpected failure', () => {
    expect(
      failureMessage({ code: 'unexpected', detail: 'TypeError: x' }, t),
    ).toBe('auth.errors.unexpected')
  })
})
