import { describe, expect, it } from 'vitest'
import { jwt } from '../../../test/support.ts'
import { decodeClaims } from './claims.ts'

describe('decodeClaims', () => {
  it('decodes claims, tolerating garbage', () => {
    expect(decodeClaims(jwt({ preferred_username: 'dora' }))).toMatchObject({
      preferred_username: 'dora',
    })
    expect(decodeClaims('nonsense')).toEqual({})
    expect(decodeClaims('a.!!!.c')).toEqual({})
  })
})
