import { describe, expect, it } from 'vitest'
import { breakpoints } from '../dashboard/types.ts'
import { railGap, railSide, railWidth } from './rail.ts'

describe('railSide', () => {
  const needed = breakpoints.lg.min + railWidth + railGap - 32

  it('puts the panel beside the dashboard while the grid keeps the wide layout next to it', () => {
    expect(railSide(needed)).toBe('beside')
    expect(railSide(1900)).toBe('beside')
  })

  it('puts it over the lower part of the screen when the grid would be squeezed below the wide layout', () => {
    expect(railSide(needed - 1)).toBe('sheet')
    expect(railSide(936)).toBe('sheet')
    expect(railSide(0)).toBe('sheet')
  })
})
