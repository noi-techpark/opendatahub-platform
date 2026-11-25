import { describe, expect, it } from 'vitest'
import { mailtoHref } from './mailto.ts'

describe('mailtoHref', () => {
  it('writes to the address with the subject encoded', () => {
    expect(mailtoHref('help@example.org', 'Open Data Hub request')).toBe(
      'mailto:help@example.org?subject=Open%20Data%20Hub%20request',
    )
  })

  it('cannot be made to add a header through the subject', () => {
    const href = mailtoHref('help@example.org', 'x&bcc=evil@example.org\n')
    expect(href).not.toContain('&bcc')
    expect(href).not.toContain('\n')
  })
})
