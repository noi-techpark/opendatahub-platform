import { mapElementMessages } from '@opendatahub/i18n'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref, shallowRef } from 'vue'
import { withSetup } from '../test/support.ts'
import { resolveOptions } from './options.ts'
import { useMapState } from './use-map-state.ts'
import type { MapHandle } from './use-map-state.ts'

const place = (key: string, title: string) => ({
  key,
  layerId: 'l',
  id: key,
  title,
  type: 'point' as const,
  count: 1,
  position: [11, 46] as [number, number],
  screen: { x: 0, y: 0 },
  box: { x: 0, y: 0, width: 1, height: 1 },
})

async function start() {
  let inView = [place('l:1', 'One')]
  const flyTo = vi.fn()
  const handle = {
    flyTo,
    featuresInView: vi.fn(() => inView),
    select: vi.fn(),
  } as unknown as MapHandle
  const options = ref(resolveOptions({}, {}).options)
  const changes = shallowRef(0)
  const events: Array<[string, unknown]> = []
  const { value: state } = await withSetup(() =>
    useMapState({
      map: ref(handle),
      options,
      layers: ref([]),
      changes,
      text: ref(mapElementMessages.en),
      emit: (name, detail) => events.push([name, detail]) > 0,
      widgetEvent: (name, detail) => events.push([name, detail]) > 0,
    }),
  )
  return {
    state,
    options,
    changes,
    flyTo,
    events,
    setInView: (next: ReturnType<typeof place>[]) => (inView = next),
  }
}

const moved = (center: [number, number], zoom: number) =>
  ({
    center,
    zoom,
    bounds: [0, 0, 1, 1],
    selected: undefined,
    layers: [],
  }) as never

describe('useMapState', () => {
  it('moves the map when the centre or the zoom is edited', async () => {
    const { options, flyTo } = await start()
    options.value = { ...options.value, lng: 12, lat: 47, zoom: 10 }
    await flushPromises()
    expect(flyTo).toHaveBeenCalledWith({ center: [12, 47], zoom: 10 })
  })

  it('leaves a panned map where it is when another option is edited', async () => {
    const { state, options, flyTo } = await start()
    state.onState(moved([9.5, 45.5], 11))
    options.value = { ...options.value, title: 'Another', rail: 'hidden' }
    await flushPromises()
    expect(flyTo).not.toHaveBeenCalled()
  })

  it('does not bring the map back to the view it already shows', async () => {
    const { state, options, flyTo } = await start()
    state.onState(moved([12, 47], 10))
    options.value = { ...options.value, lng: 12, lat: 47, zoom: 10 }
    await flushPromises()
    expect(flyTo).not.toHaveBeenCalled()
  })

  it('tells the page where the map went, once per move', async () => {
    const { state, events } = await start()
    state.onState(moved([9.123456, 45.5], 11.04))
    state.onState(moved([9.123456, 45.5], 11.04))
    const changes = events.filter(([name]) => name === 'change')
    expect(changes).toEqual([['change', { lng: 9.1235, lat: 45.5, zoom: 11 }]])
  })

  it('keeps the same list of places in view while they have not changed, so a row under the pointer stays', async () => {
    const { state, changes, setInView } = await start()
    state.onState(moved([11, 46], 8))
    const first = state.inView.value
    expect(first).toHaveLength(1)
    changes.value += 1
    await flushPromises()
    expect(state.inView.value).toBe(first)
    setInView([place('l:1', 'One'), place('l:2', 'Two')])
    changes.value += 1
    await flushPromises()
    expect(state.inView.value).toHaveLength(2)
    expect(state.inView.value).not.toBe(first)
  })
})
