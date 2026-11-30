import type { MapFeatureInput } from 'opendatahub-vue-design/map'
import { describe, expect, it } from 'vitest'
import { pointsExtent } from './live-extent.ts'

const point = (id: string, lng: number, lat: number): MapFeatureInput => ({
  id,
  title: id,
  geometry: { type: 'Point', coordinates: [lng, lat] },
})

describe('pointsExtent', () => {
  it('is the box around the points', () => {
    expect(
      pointsExtent([
        point('a', 11, 46),
        point('b', 12, 47),
        point('c', 11.5, 45),
      ]),
    ).toEqual([11, 45, 12, 47])
  })

  it('is a single point for one vehicle and nothing for none', () => {
    expect(pointsExtent([point('a', 11, 46)])).toEqual([11, 46, 11, 46])
    expect(pointsExtent([])).toBeUndefined()
  })
})
