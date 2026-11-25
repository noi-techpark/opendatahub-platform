import { describe, expect, it } from 'vitest'
import { previewCandidates, previewLayers } from './preview.ts'
import type { Distribution } from './types.ts'

const tiles = {
  tiles: 'https://catalog.example/tiles/{z}/{x}/{y}.pbf',
  layers: ['stations'],
  minzoom: 8,
  maxzoom: 18,
}

function distribution(id: string, enhancement: object): Distribution {
  return {
    id,
    datasetId: 'parking',
    detail: { en: { title: `Title of ${id}` }, de: { title: `Titel ${id}` } },
    nature: 'static',
    enhancement: { facts: [], ...enhancement },
  } as unknown as Distribution
}

describe('previewCandidates', () => {
  it('leaves out realtime and retired distributions, which the dataset map never draws', () => {
    const items = [
      { id: 'a', nature: 'static', lifecycle: 'supported' },
      { id: 'b', nature: 'realtime', lifecycle: 'supported' },
      { id: 'c', nature: 'archive', lifecycle: 'retired' },
      { id: 'd', nature: 'archive', lifecycle: 'beta' },
    ] as const
    expect(previewCandidates([...items]).map((item) => item.id)).toEqual([
      'a',
      'd',
    ])
  })
})

describe('previewLayers', () => {
  it('keeps the distributions with tiles, titled in the language of the page', () => {
    const layers = previewLayers(
      [
        distribution('a', { preview: tiles, bbox: [11, 46, 12, 47] }),
        distribution('b', {}),
      ],
      'de',
    )
    expect(layers).toEqual([
      {
        id: 'a',
        title: 'Titel a',
        nature: 'static',
        preview: tiles,
        bbox: [11, 46, 12, 47],
      },
    ])
  })

  it('drops an extent that is not a box on the globe', () => {
    const [layer] = previewLayers(
      [distribution('a', { preview: tiles, bbox: [12, 46, 11, 47] })],
      'en',
    )
    expect(layer?.bbox).toBeUndefined()
  })
})
