import { describe, expect, it } from 'vitest'
import { areaToolUrl } from './tools.ts'

const distribution = { id: 'parking.inventory', datasetId: 'parking' }

describe('areaToolUrl', () => {
  it('fills the bounding box as west,south,east,north in one encoded value', () => {
    expect(
      areaToolUrl(
        'https://x.example/{distributionId}?bbox={bbox}',
        distribution,
        [11.3, 46.4, 11.4, 46.5],
      ),
    ).toBe('https://x.example/parking.inventory?bbox=11.3%2C46.4%2C11.4%2C46.5')
  })

  it('fills the shape as WKT, longitude then latitude, in one encoded value', () => {
    const url = areaToolUrl(
      'https://x.example/?polygon={shape}',
      distribution,
      [11.3, 46.4, 11.4, 46.5],
    )
    expect(decodeURIComponent(url.split('polygon=')[1]!)).toBe(
      'POLYGON ((11.3 46.4, 11.4 46.4, 11.4 46.5, 11.3 46.5, 11.3 46.4))',
    )
    expect(url).not.toContain(' ')
  })
})
