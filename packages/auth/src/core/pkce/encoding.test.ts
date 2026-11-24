import { describe, expect, it } from 'vitest'
import { base64Url, challengeFor, randomToken } from './encoding.ts'

describe('PKCE encoding', () => {
  it('derives the challenge of RFC 7636 appendix B', async () => {
    expect(
      await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('encodes base64url without padding', () => {
    expect(base64Url(new Uint8Array([251, 255, 254]))).toBe('-__-')
  })

  it('draws a different URL-safe token every time', () => {
    const [first, second] = [randomToken(), randomToken()]
    expect(first).not.toBe(second)
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/)
  })
})
