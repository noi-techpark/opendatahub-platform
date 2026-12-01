import { describe, expect, it } from 'vitest'
import { manifestById } from './manifests.ts'
import { presetOf, presetSizes } from './sizes.ts'

describe('size presets', () => {
  it('make Medium the starting size, Small and Large smaller and larger within the limits', () => {
    const chart = manifestById('odh-timeseries-chart')!
    const sizes = presetSizes(chart)
    expect(sizes.medium).toEqual(chart.defaultSize)
    expect(sizes.small.w).toBeLessThan(sizes.medium.w)
    expect(sizes.large.w).toBeGreaterThan(sizes.medium.w)
    expect(sizes.large.w).toBeLessThanOrEqual(12)
  })

  it('never go under the minimum or over the maximum of the widget', () => {
    const title = manifestById('console.section-title')!
    const sizes = presetSizes(title)
    for (const size of Object.values(sizes)) {
      expect(size.w).toBeGreaterThanOrEqual(title.minSize.w)
      expect(size.h).toBeLessThanOrEqual(title.maxSize!.h)
    }
  })

  it('name the preset a size is, and none for a size set by hand', () => {
    const sizes = presetSizes(manifestById('console.tokens')!)
    expect(presetOf(sizes.large, sizes)).toBe('large')
    expect(presetOf({ w: 11, h: 11 }, sizes)).toBeUndefined()
  })
})
