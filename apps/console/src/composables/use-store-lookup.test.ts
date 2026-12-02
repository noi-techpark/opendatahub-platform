import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { appPlugins, config, fakeIam } from '../../test/support.ts'
import {
  carsharingId,
  descriptor,
  storeWidgets,
  withOptIn,
} from '../../test/store.ts'
import { STORE_LOOKUP_TTL_MS, useStoreLookup } from './use-store-lookup.ts'

let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetcher = vi.fn(async () => Response.json(descriptor()))
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

/** The lookup of one app, read at the time `clock` says, for a person who opted in or not. */
function lookupOfApp(
  clock: { now: number },
  optedIn = true,
  blocked: typeof storeWidgets.blocked = [],
) {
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
          config: { ...config, storeWidgets: { ...storeWidgets, blocked } },
          iam: fakeIam({ getData: withOptIn(optedIn) }),
        }),
      },
    },
  )
  return async (version = 'c577cd12') => {
    await flushPromises()
    return lookup(carsharingId, version)
  }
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

  it('reads nothing for a person who has not opted in', async () => {
    const lookup = lookupOfApp({ now: 0 }, false)
    expect(await lookup()).toEqual({ ok: false, failure: 'unreachable' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("reads nothing for a blocked component and gives the operator's reason", async () => {
    const lookup = lookupOfApp({ now: 0 }, true, [
      { id: carsharingId, reason: 'Sends options to a tracker.' },
    ])
    expect(await lookup()).toEqual({
      ok: false,
      failure: 'blocked',
      reason: 'Sends options to a tracker.',
    })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('blocks one version and reads the others', async () => {
    const lookup = lookupOfApp({ now: 0 }, true, [
      { id: carsharingId, version: 'c577cd12' },
    ])
    expect(await lookup('c577cd12')).toEqual({ ok: false, failure: 'blocked' })
    fetcher.mockResolvedValueOnce(
      Response.json(descriptor({ versionTag: 'd1' })),
    )
    expect((await lookup('d1')).ok).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
