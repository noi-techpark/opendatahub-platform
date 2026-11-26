import { describe, expect, it } from 'vitest'
import MapElement from './MapElement.vue'
import { optionNames, resolveOptions, schema } from './options.ts'

describe('resolveOptions', () => {
  it('fills the defaults of the schema', () => {
    const { options, errors } = resolveOptions({}, undefined)
    expect(errors).toEqual([])
    expect(options).toMatchObject({
      lng: 11.35,
      lat: 46.5,
      zoom: 8,
      layers: [],
      rail: 'open',
      category: '',
      detail: 'panel',
      tools: [],
      cluster: '',
      marker: 'pin',
      attribution: 'auto',
      apiBase: '/v1',
    })
  })

  it('reads attributes as text, lists as JSON or separated by commas', () => {
    const { options } = resolveOptions(
      {
        zoom: '11.5',
        layers: '["parking","transit.gtfs-rt"]',
        tools: 'databrowser, analytics',
        rail: 'collapsed',
      },
      undefined,
    )
    expect(options).toMatchObject({
      zoom: 11.5,
      layers: ['parking', 'transit.gtfs-rt'],
      tools: ['databrowser', 'analytics'],
      rail: 'collapsed',
    })
  })

  it('lets the config, a JSON text or an object, win over the attributes', () => {
    const fromText = resolveOptions({ zoom: '5' }, '{"zoom":9,"title":"T"}')
    expect(fromText.options).toMatchObject({ zoom: 9, title: 'T' })
    const fromObject = resolveOptions({ zoom: '5' }, { zoom: 10 })
    expect(fromObject.options.zoom).toBe(10)
  })

  it('corrects what is wrong instead of throwing', () => {
    const { options, errors } = resolveOptions(
      { lat: '95', rail: 'sideways' },
      '{not json',
    )
    expect(options.lat).toBe(90)
    expect(options.rail).toBe('open')
    expect(errors.length).toBeGreaterThan(0)
  })

  it('keeps at most ten layers and drops what the schema does not know', () => {
    const many = Array.from({ length: 12 }, (_, index) => `d-${index}`)
    const { options } = resolveOptions({}, { layers: many, unknown: 1 })
    expect(options.layers).toHaveLength(10)
    expect(options).not.toHaveProperty('unknown')
  })
})

describe('the element', () => {
  it('declares a property for every option of the schema, and the config, the language and the fetch', () => {
    const declared = Object.keys(
      (MapElement as unknown as { props: Record<string, unknown> }).props,
    )
    expect(declared.sort()).toEqual(
      [...optionNames, 'config', 'lang', 'fetcher'].sort(),
    )
  })

  it('keeps the options of the console widget it replaces', () => {
    for (const name of [
      'title',
      'lng',
      'lat',
      'zoom',
      'layers',
      'rail',
      'category',
      'apiBase',
      'styleUrl',
    ]) {
      expect(schema.properties).toHaveProperty(name)
    }
    expect(
      (schema.properties.apiBase as { 'x-hidden'?: boolean })['x-hidden'],
    ).toBe(true)
    expect(
      (schema.properties.styleUrl as { 'x-hidden'?: boolean })['x-hidden'],
    ).toBe(true)
  })
})
