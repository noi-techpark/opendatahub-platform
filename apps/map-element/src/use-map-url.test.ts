import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, watch } from 'vue'
import { withSetup } from '../test/support.ts'
import { resolveOptions } from './options.ts'
import { useMapUrl } from './use-map-url.ts'
import type { MapHandle } from './use-map-state.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

async function start(urlPrefix: string, address = '/') {
  window.history.replaceState(null, '', address)
  const base = ref(resolveOptions({ urlPrefix }, {}).options)
  const flyTo = vi.fn()
  const inputs = {
    active: ref<string[]>([]),
    selected: ref<string>(),
    query: ref(''),
    map: ref({ flyTo } as unknown as MapHandle),
  }
  const { value } = await withSetup(() => {
    const url = useMapUrl(base)
    url.mirror(inputs)
    return url
  })
  return { url: value, base, flyTo, ...inputs }
}

const search = () => window.location.search

describe('useMapUrl with a prefix', () => {
  it('writes what the element holds, and nothing else', async () => {
    const { active, selected, query } = await start('m.')
    selected.value = 'parking:7'
    active.value = ['parking']
    query.value = 'park'
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.layers=parking&m.sel=parking:7&m.q=park')
  })

  it('leaves out the layers the options already name', async () => {
    const { active, base } = await start('m.')
    base.value = { ...base.value, layers: ['a', 'b'] }
    active.value = ['a', 'b']
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('')
    active.value = []
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.layers=')
  })

  it('starts from the address: layers, view, place and search', async () => {
    const { url } = await start(
      'm.',
      '/?m.layers=a,b&m.map=12/46.25/11.5&m.sel=a:1&m.q=bus&other=1',
    )
    expect(url.options.value).toMatchObject({
      layers: ['a', 'b'],
      lng: 11.5,
      lat: 46.25,
      zoom: 12,
      selected: 'a:1',
      query: 'bus',
    })
  })

  it('follows the address when Back changes it', async () => {
    const { url, flyTo } = await start('m.', '/?m.sel=a:1&m.map=12/46.25/11.5')
    window.history.replaceState(null, '', '/?m.sel=b:2&m.map=9/47/12')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await flushPromises()
    expect(url.options.value.selected).toBe('b:2')
    expect(flyTo).toHaveBeenCalledWith({ center: [12, 47], zoom: 9 })
  })

  it('reads an invalid value as absent and keeps every other parameter', async () => {
    const { url, selected } = await start('m.', '/?m.map=north&m.sel=x&utm=1')
    expect(url.options.value).toMatchObject({ selected: '', lng: 11.35 })
    selected.value = 'a:1'
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.map=north&m.sel=a:1&utm=1')
  })

  it('drops a place the map did not find by replacing the entry, so Back is not trapped', async () => {
    const { url, selected } = await start('m.', '/?m.sel=a:1')
    selected.value = 'a:1'
    await vi.advanceTimersByTimeAsync(0)
    const entries = window.history.length
    url.onError({ code: 'selection-not-found', message: 'a:1' })
    selected.value = undefined
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('')
    expect(window.history.length).toBe(entries)
  })

  it('replaces the selection in the address in place, as a link from before a split is resolved', async () => {
    const { url } = await start('m.', '/?m.sel=a:1&m.map=12/46.25/11.5')
    const entries = window.history.length
    url.replaceSelection('a/stops:1')
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.sel=a/stops:1&m.map=12/46.25/11.5')
    expect(window.history.length).toBe(entries)
    url.replaceSelection(undefined)
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.map=12/46.25/11.5')
  })

  it('says when the address would grow too long, and stops writing', async () => {
    const { url, active } = await start('m.')
    const seen = vi.fn()
    watch(() => url.options.value.layers, seen)
    active.value = Array.from(
      { length: 90 },
      (_, i) => `${'x'.repeat(100)}${i}`,
    )
    await vi.advanceTimersByTimeAsync(300)
    expect(url.overflow.value).toBe(true)
    expect(search()).toBe('')
  })
})

describe('useMapUrl limits', () => {
  it('does not write a search the address could not read back', async () => {
    const { query } = await start('m.', '/?m.q=bus')
    query.value = 'q'.repeat(81)
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?m.q=bus')
  })

  it('keeps what the person set when the address would grow too long', async () => {
    const { url, active } = await start('m.')
    const seen = vi.fn()
    watch(() => url.options.value.layers, seen)
    active.value = Array.from(
      { length: 90 },
      (_, i) => `${'x'.repeat(100)}${i}`,
    )
    await vi.advanceTimersByTimeAsync(300)
    expect(url.overflow.value).toBe(true)
    expect(url.options.value.layers).toHaveLength(90)
  })
})

describe('useMapUrl without a prefix', () => {
  it('reads and writes nothing, and hands the options through', async () => {
    const { url, base, active, selected, query } = await start(
      '',
      '/?layers=a&sel=a:1',
    )
    active.value = ['b']
    selected.value = 'b:2'
    query.value = 'bus'
    await vi.advanceTimersByTimeAsync(300)
    expect(search()).toBe('?layers=a&sel=a:1')
    expect(url.options.value).toBe(base.value)
    expect(url.options.value.layers).toEqual([])
  })
})
