import { describe, expect, it } from 'vitest'
import { previewCandidates, previewLayers } from './preview.ts'
import type { Dataset } from './types.ts'

const tiles = {
  tiles: 'https://catalog.example/tiles/{z}/{x}/{y}.pbf',
  layers: ['stations'],
  minzoom: 8,
  maxzoom: 18,
}

function dataset(id: string, enhancement: object): Dataset {
  return {
    id,
    collectionId: 'parking',
    detail: { en: { title: `Title of ${id}` }, de: { title: `Titel ${id}` } },
    nature: 'static',
    enhancement: { facts: [], ...enhancement },
  } as unknown as Dataset
}

describe('previewCandidates', () => {
  it('leaves out realtime and retired datasets, which the collection map never draws', () => {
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
  it('keeps the datasets with tiles, titled in the language of the page', () => {
    const layers = previewLayers(
      [
        dataset('a', { preview: tiles, bbox: [11, 46, 12, 47] }),
        dataset('b', {}),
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
      [dataset('a', { preview: tiles, bbox: [12, 46, 11, 47] })],
      'en',
    )
    expect(layer?.bbox).toBeUndefined()
  })
})
