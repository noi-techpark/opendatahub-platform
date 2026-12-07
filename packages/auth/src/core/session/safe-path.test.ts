import { describe, expect, it } from 'vitest'
import { safePath } from './safe-path.ts'

describe('safePath', () => {
  it.each([
    ['/a/b?c=1#d', '/a/b?c=1#d'],
    ['/', '/'],
    ['/collections/parking', '/collections/parking'],
    ['http://localhost:3000/here?x=1', '/here?x=1'],
  ])('keeps %s on this origin', (given, expected) => {
    expect(safePath(given)).toBe(expected)
  })

  it.each([
    ['a protocol-relative URL', '//evil.example'],
    ['a protocol-relative URL with a path', '//evil.example/x'],
    ['a backslash after the slash', '/\\evil.example'],
    ['a dot segment leaving two slashes', '/.//evil.example'],
    ['a parent segment leaving two slashes', '/a/..//evil.example/x'],
    ['a tab after the slash', '/\t/evil.example'],
    ['a newline after the slash', '/\n/evil.example'],
    ['a carriage return after the slash', '/\r/evil.example'],
    ['an absolute URL', 'https://evil.example'],
    ['an absolute URL on another port', 'http://localhost:3001/x'],
    ['a script URL', 'javascript:alert(1)'],
    ['nothing', undefined],
    ['null', null],
    ['an empty string', ''],
  ])('falls back to the root for %s', (_label, given) => {
    expect(safePath(given)).toBe('/')
  })
})
