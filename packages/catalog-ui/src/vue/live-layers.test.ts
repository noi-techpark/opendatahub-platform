import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { gtfsSample } from '../../test/samples.ts'
import type { LiveFeedSpec } from '../core/map/layers.ts'
import { useLiveLayers } from './live-layers.ts'

const feed = (layerId: string): LiveFeedSpec => ({
  layerId,
  url: `https://feed.example/${layerId}`,
  kind: 'gtfs-rt-json',
  intervalMs: 20_000,
})

const layer = (id: string): MapLayerSpec => ({
  id,
  title: `Layer ${id}`,
  source: { type: 'live', marker: 'callout', features: [] },
})

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function setup(initial: string[]) {
  const fetcher = vi.fn(async () => new Response(gtfsSample))
  const feeds = ref(initial.map(feed))
  const scope = effectScope()
  const live = scope.run(() =>
    useLiveLayers({
      layers: [layer('a'), layer('b'), { id: 'tiles', title: 'Tiles' }],
      feeds,
      fetcher: fetcher as unknown as typeof fetch,
    }),
  )!
  return { fetcher, feeds, scope, live }
}

describe('useLiveLayers', () => {
  it('reads the feeds that are on, puts the positions into their layers and keeps the rest of the source', async () => {
    const { live, fetcher, scope } = setup(['a'])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [a, b, tiles] = live.mapLayers.value
    expect(a!.source).toMatchObject({ type: 'live', marker: 'callout' })
    expect(
      a!.source?.type === 'live' ? a!.source.features.length : 0,
    ).toBeGreaterThan(0)
    expect(b!.source).toMatchObject({ features: [] })
    expect(tiles!.source).toBeUndefined()
    scope.stop()
  })

  it('stops reading a feed turned off and forgets its positions, and reads it again when it is back', async () => {
    const { live, feeds, fetcher, scope } = setup(['a', 'b'])
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(2)
    feeds.value = [feed('b')]
    await nextTick()
    expect(live.positions.value.has('a')).toBe(false)
    expect(live.lines.value.map((line) => line.layerId)).toEqual(['b'])
    await vi.advanceTimersByTimeAsync(20_000)
    expect(fetcher).toHaveBeenCalledTimes(3)
    feeds.value = [feed('a'), feed('b')]
    await vi.advanceTimersByTimeAsync(0)
    expect(fetcher).toHaveBeenCalledTimes(4)
    scope.stop()
  })

  it('says waiting before the first answer, then how many vehicles it holds', async () => {
    const { live, scope } = setup(['a'])
    expect(live.lines.value[0]).toMatchObject({ state: 'waiting', count: 0 })
    await vi.advanceTimersByTimeAsync(0)
    expect(live.lines.value[0]).toMatchObject({ state: 'ok', count: 3 })
    scope.stop()
  })

  it('stops reading when its scope ends', async () => {
    const { fetcher, scope } = setup(['a'])
    await vi.advanceTimersByTimeAsync(0)
    scope.stop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
