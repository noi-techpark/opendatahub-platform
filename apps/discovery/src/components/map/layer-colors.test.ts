import { describe, expect, it } from 'vitest'
import { layerColor, layerInitial } from './layer-colors.ts'

describe('layer colours', () => {
  it('uses the eight colours in order, then starts again', () => {
    expect(layerColor(0)).toBe('map-kind-1')
    expect(layerColor(7)).toBe('map-kind-8')
    expect(layerColor(8)).toBe('map-kind-1')
  })

  it('gives a letter only to the layers whose colour repeats, a new one each round', () => {
    expect(layerInitial(7)).toBeUndefined()
    expect(layerInitial(8)).toBe('A')
    expect(layerInitial(15)).toBe('A')
    expect(layerInitial(16)).toBe('B')
  })
})
