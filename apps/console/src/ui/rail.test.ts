import { describe, expect, it } from 'vitest'
import { breakpoints } from '../dashboard/types.ts'
import { railEdge, railGap, railSide, railWidth } from './rail.ts'

describe('railSide', () => {
  const needed = breakpoints.lg.min + railWidth + railGap - 32

  it('puts the panel beside the dashboard while the grid keeps the wide layout next to it', () => {
    expect(railSide(needed, false)).toBe('beside')
    expect(railSide(1900, false)).toBe('beside')
  })

  it('lays it over the right edge where the grid would be squeezed below the wide layout', () => {
    expect(railSide(needed - 1, false)).toBe('over')
    expect(railSide(936, false)).toBe('over')
    expect(railSide(0, false)).toBe('over')
  })

  it('rises from the bottom on a phone, however wide the row', () => {
    expect(railSide(300, true)).toBe('sheet')
    expect(railSide(1900, true)).toBe('sheet')
  })
})

describe('railEdge', () => {
  it('stands at the right unless the widget reaches under it', () => {
    expect(railEdge({ left: 300, right: 500 }, 1024)).toBe('right')
    expect(railEdge({ left: 536, right: 752 }, 1024)).toBe('left')
  })

  it('stays at the right when the widget would be under either edge', () => {
    expect(railEdge({ left: 300, right: 1000 }, 1024)).toBe('right')
  })
})
