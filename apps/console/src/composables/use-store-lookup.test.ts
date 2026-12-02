import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { appPlugins, config } from '../../test/support.ts'
import { carsharingId, descriptor, storeWidgets } from '../../test/store.ts'
import { STORE_LOOKUP_TTL_MS, useStoreLookup } from './use-store-lookup.ts'

let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetcher = vi.fn(async () => Response.json(descriptor()))
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

/** The lookup of one app, read at the time `clock` says. */
function lookupOfApp(clock: { now: number }) {
  let lookup!: ReturnType<typeof useStoreLookup>['lookup']
  mount(
    defineComponent({
      setup() {
        lookup = useStoreLookup(() => clock.now).lookup
        return () => null
      },
    }),
    {
      global: {
        plugins: appPlugins({
          signedIn: true,
          config: { ...config, storeWidgets },
        }),
      },
    },
  )
  return (version = 'c577cd12') => lookup(carsharingId, version)
}

describe('useStoreLookup', () => {
  it('shares one answer per version within its time, and reads again after it', async () => {
    const clock = { now: 0 }
    const lookup = lookupOfApp(clock)
    await lookup()
    clock.now = STORE_LOOKUP_TTL_MS - 1
    await lookup()
    expect(fetcher).toHaveBeenCalledTimes(1)
    clock.now = STORE_LOOKUP_TTL_MS
    await lookup()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps the answers of one app from another', async () => {
    const clock = { now: 0 }
    await lookupOfApp(clock)()
    await lookupOfApp(clock)()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('reads a failed version again next time', async () => {
    const clock = { now: 0 }
    const lookup = lookupOfApp(clock)
    fetcher.mockResolvedValueOnce(Response.json({}, { status: 503 }))
    expect(await lookup()).toEqual({ ok: false, failure: 'unreachable' })
    expect((await lookup()).ok).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
