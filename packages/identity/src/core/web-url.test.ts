import { describe, expect, it } from 'vitest'
import { isWebUrl } from './web-url.ts'

describe('isWebUrl', () => {
  it.each([
    ['https://backoffice.example/catalog', true],
    ['http://localhost:3100', true],
    ['javascript:alert(1)', false],
    ['JavaScript:alert(1)', false],
    ['data:text/html,<script>alert(1)</script>', false],
    ['vbscript:x', false],
    ['//evil.example', false],
    ['/relative', false],
    ['', false],
  ])('%j is %s', (url, expected) => {
    expect(isWebUrl(url)).toBe(expected)
  })
})
