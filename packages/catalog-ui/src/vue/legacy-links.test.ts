import { describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useLegacyLayers, useLegacySelection } from './legacy-links.ts'

const known = ['a.gtfs/routes', 'a.gtfs/stops', 'b.parking']

describe('useLegacyLayers', () => {
  function setup(named: string[] | undefined, layers: string[] = known) {
    const address = ref(named)
    const knownRef = ref(layers)
    const written: string[][] = []
    effectScope().run(() =>
      useLegacyLayers({
        known: () => knownRef.value,
        named: () => address.value,
        write: (ids) => {
          written.push(ids)
          address.value = ids
        },
      }),
    )
    return { address, knownRef, written }
  }

  it('rewrites the id of a split distribution to its parts', () => {
    const { written } = setup(['a.gtfs', 'b.parking'])
    expect(written).toEqual([['a.gtfs/routes', 'a.gtfs/stops', 'b.parking']])
  })

  it('writes nothing for an address that names current layers or none', () => {
    expect(setup(['a.gtfs/stops']).written).toEqual([])
    expect(setup(undefined).written).toEqual([])
  })

  it('waits until the map has layers, then rewrites', async () => {
    const { knownRef, written } = setup(['a.gtfs'], [])
    expect(written).toEqual([])
    knownRef.value = known
    await nextTick()
    expect(written).toEqual([['a.gtfs/routes', 'a.gtfs/stops']])
  })
})

describe('useLegacySelection', () => {
  function setup(initial: string | undefined) {
    const selected = ref(initial)
    const knownRef = ref(known)
    const chosen: Array<string | undefined> = []
    const { onError } = effectScope().run(() =>
      useLegacySelection({
        known: () => knownRef.value,
        selected: () => selected.value,
        select: (key) => {
          chosen.push(key)
          selected.value = key
        },
      }),
    )!
    // What the map does on a miss: report it, then clear the selection.
    async function miss(key: string) {
      onError({ code: 'selection-not-found', message: key })
      selected.value = undefined
      await Promise.resolve()
    }
    return { selected, chosen, miss }
  }

  it('moves the selection of a split distribution to its first part', () => {
    const { chosen } = setup('a.gtfs:stop/7')
    expect(chosen).toEqual(['a.gtfs/routes:stop/7'])
  })

  it('tries the next part when the map does not find the record in the first', async () => {
    const { chosen, miss, selected } = setup('a.gtfs:stop/7')
    await miss('a.gtfs/routes:stop/7')
    expect(chosen).toEqual(['a.gtfs/routes:stop/7', 'a.gtfs/stops:stop/7'])
    expect(selected.value).toBe('a.gtfs/stops:stop/7')
  })

  it('leaves the selection dropped when no part holds the record', async () => {
    const { chosen, miss, selected } = setup('a.gtfs:nothing')
    await miss('a.gtfs/routes:nothing')
    await miss('a.gtfs/stops:nothing')
    expect(chosen).toHaveLength(2)
    expect(selected.value).toBeUndefined()
  })

  it('ignores the misses of selections it did not move', async () => {
    const { chosen, miss } = setup('b.parking:1')
    await miss('b.parking:1')
    expect(chosen).toEqual([])
  })
})
