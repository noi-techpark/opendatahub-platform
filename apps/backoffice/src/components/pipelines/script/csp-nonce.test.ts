import { describe, expect, it } from 'vitest'
import { styleNonce } from './csp-nonce.ts'

describe('styleNonce', () => {
  it('is no extension without the meta element of the image', () => {
    expect(styleNonce(document)).toEqual([])
  })

  it('is an extension once the image has written the nonce', () => {
    const meta = document.createElement('meta')
    meta.name = 'csp-nonce'
    meta.content = 'abc123'
    document.head.append(meta)
    try {
      expect(styleNonce(document)).not.toEqual([])
    } finally {
      meta.remove()
    }
  })
})
