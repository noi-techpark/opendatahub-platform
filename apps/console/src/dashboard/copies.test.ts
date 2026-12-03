import { describe, expect, it } from 'vitest'
import { hasCopy } from './copies.ts'
import type { PlacedWidget } from './types.ts'

const cell = { x: 0, y: 0, w: 1, h: 1 }
const widget = (
  id: string,
  type: string,
  options: Record<string, unknown>,
): PlacedWidget => ({
  id,
  type,
  options,
  layout: { lg: cell, md: cell, xs: cell },
})

describe('hasCopy', () => {
  const list = [
    widget('a', 'console.link', { title: 'One', url: 'https://x.test/a' }),
    widget('b', 'console.link', { title: 'Two', url: 'https://x.test/a' }),
    widget('c', 'console.link', { title: 'One', url: 'https://x.test/c' }),
    widget('d', 'console.text', { text: 'Hello' }),
  ]

  it('finds a widget of the same kind with the same options but the title', () => {
    expect(hasCopy(list, 'a')).toBe(true)
    expect(hasCopy(list, 'b')).toBe(true)
  })

  it('does not count another address, another kind or the widget itself', () => {
    expect(hasCopy(list, 'c')).toBe(false)
    expect(hasCopy(list, 'd')).toBe(false)
    expect(hasCopy(list, 'missing')).toBe(false)
  })
})
