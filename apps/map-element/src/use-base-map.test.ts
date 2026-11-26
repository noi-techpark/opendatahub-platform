import { mapElementMessages } from '@opendatahub/i18n'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { withSetup } from '../test/support.ts'
import { resolveOptions } from './options.ts'
import { emptyStyle, useBaseMap } from './use-base-map.ts'
import type { MapHandle } from './use-map-state.ts'

describe('emptyStyle', () => {
  it('draws a background and takes glyphs from the host of the style', () => {
    expect(emptyStyle('https://tiles.example/styles/positron')).toEqual({
      version: 8,
      glyphs: 'https://tiles.example/fonts/{fontstack}/{range}.pbf',
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': '#eef0f3' },
        },
      ],
    })
  })

  it('has no glyphs when the style has no address', () => {
    expect(emptyStyle('/relative')).not.toHaveProperty('glyphs')
  })
})

function fakeMap() {
  const handlers = new Map<string, Array<(event: unknown) => void>>()
  const instance = {
    on: (name: string, handler: (event: unknown) => void) =>
      handlers.set(name, [...(handlers.get(name) ?? []), handler]),
  }
  const fire = (name: string, event: unknown = {}) =>
    handlers.get(name)?.forEach((handler) => handler(event))
  return { instance, fire }
}

async function start(styleUrl = 'https://tiles.example/styles/positron') {
  const { instance, fire } = fakeMap()
  const map = ref({ map: instance } as unknown as MapHandle)
  const options = ref(resolveOptions({}, { styleUrl }).options)
  const events: Array<[string, unknown]> = []
  const { value: baseMap } = await withSetup(() =>
    useBaseMap({
      map,
      options,
      text: ref(mapElementMessages.en),
      widgetEvent: (name, detail) => events.push([name, detail]) > 0,
    }),
  )
  return { baseMap, fire, options, events }
}

describe('useBaseMap', () => {
  it('keeps the style it is given while it loads', async () => {
    const { baseMap, fire } = await start()
    fire('style.load')
    fire('error', { error: new Error('tile') })
    expect(baseMap.failed.value).toBe(false)
    expect(baseMap.style.value).toBe('https://tiles.example/styles/positron')
  })

  it('falls back to an empty style when the base map never loads, and tells the page once', async () => {
    const { baseMap, fire, events } = await start()
    fire('error', { error: new Error('Failed to fetch') })
    fire('error', { error: new Error('again') })
    expect(baseMap.failed.value).toBe(true)
    expect(baseMap.style.value).toMatchObject({
      version: 8,
      layers: [{ type: 'background' }],
    })
    expect(events).toEqual([
      [
        'error',
        {
          message: mapElementMessages.en.notes.noBaseMap,
          code: 'base-map',
          detail: 'Failed to fetch',
        },
      ],
    ])
  })

  it('tries the style again when it is changed', async () => {
    const { baseMap, fire, options } = await start()
    fire('error', { error: new Error('x') })
    expect(baseMap.failed.value).toBe(true)
    options.value = {
      ...options.value,
      styleUrl: 'https://other.example/style',
    }
    await flushPromises()
    expect(baseMap.failed.value).toBe(false)
    expect(baseMap.style.value).toBe('https://other.example/style')
  })
})
