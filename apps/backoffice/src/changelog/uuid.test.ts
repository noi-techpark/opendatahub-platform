import { describe, expect, it } from 'vitest'
import { uuidv7 } from './uuid.ts'

describe('uuidv7', () => {
  it('carries the milliseconds first, then version 7 and the RFC variant', () => {
    const id = uuidv7(0x0193f0a15c2e, (bytes) => bytes.fill(0xff))
    expect(id).toBe('0193f0a1-5c2e-7fff-bfff-ffffffffffff')
  })

  it('sorts in the order the ids were made', () => {
    const earlier = uuidv7(1_700_000_000_000)
    const later = uuidv7(1_700_000_000_001)
    expect(earlier < later).toBe(true)
    expect(later).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
  })
})
