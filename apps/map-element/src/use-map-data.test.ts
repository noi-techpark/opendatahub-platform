import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { fakeFetch, json, withSetup } from '../test/support.ts'
import { resolveOptions } from './options.ts'
import { useMapData } from './use-map-data.ts'

const entryTitles = { routes: 'Routes', stops: 'Stops' }

const tiles = (key: string) =>
  `https://tiles.example/layers/{z}/{x}/{y}.pbf?keys=${key}`

const transit = {
  id: 'transit',
  detail: { en: { title: 'Public transport' } },
  categories: ['mobility'],
  preview: {
    tiles: tiles('transit.gtfs'),
    layers: ['points'],
    minzoom: 4,
    maxzoom: 16,
  },
  distributions: [
    {
      id: 'transit.gtfs',
      title: { en: 'GTFS' },
      standard: { name: 'gtfs' },
      mediaType: 'application/zip',
      nature: 'static',
      lifecycle: 'supported',
    },
    {
      id: 'transit.rt',
      title: { en: 'Vehicles' },
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
      mediaType: 'application/json',
      nature: 'realtime',
      lifecycle: 'supported',
      accessURL: 'https://feed.example/vp',
    },
    {
      id: 'transit.pb',
      title: { en: 'Protobuf' },
      standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
      mediaType: 'application/x-protobuf',
      nature: 'realtime',
      lifecycle: 'supported',
    },
  ],
}
const parking = {
  id: 'parking',
  detail: { en: { title: 'Parking' } },
  categories: ['mobility'],
  preview: {
    tiles: tiles('parking.inventory'),
    layers: ['p'],
    minzoom: 4,
    maxzoom: 16,
  },
}
const vehicles = {
  id: 'transit.rt',
  datasetId: 'transit',
  detail: { en: { title: 'Vehicles' } },
  standard: { name: 'gtfs-rt', entity: 'VehiclePosition' },
  mediaType: 'application/json',
  nature: 'realtime',
  accessURL: 'https://feed.example/vp',
  enhancement: { facts: [] },
}

const gtfs = {
  id: 'transit.gtfs',
  datasetId: 'transit',
  detail: { en: { title: 'GTFS' } },
  standard: { name: 'gtfs' },
  mediaType: 'application/zip',
  nature: 'static',
  accessURL: 'https://files.example/gtfs.zip',
  enhancement: { facts: [], preview: transit.preview },
}

function routes(over: Record<string, () => Response> = {}) {
  return {
    '/v1/datasets': () => json({ items: [transit, parking], total: 2 }),
    '/v1/datasets/transit': () => json(transit),
    '/v1/distributions/transit.rt': () => json(vehicles),
    '/v1/distributions/transit.gtfs': () => json(gtfs),
    '/v1/tools': () => json({ items: [] }),
    ...over,
  }
}

async function start(
  config: unknown,
  answers = routes(),
  errors: string[] = [],
) {
  const { fetcher, asked } = fakeFetch(answers)
  const options = ref(resolveOptions({}, config).options)
  const { value: data } = await withSetup(() =>
    useMapData({
      options,
      lang: ref('en'),
      entryTitles: ref(entryTitles),
      fetcher: ref(fetcher),
      onError: (message) => errors.push(message),
    }),
  )
  return { data, asked, errors, options }
}

describe('useMapData', () => {
  it('lists the datasets with a map, in the order the catalog gives them, none on', async () => {
    const { data } = await start({})
    expect(data.railState.value).toBe('ready')
    expect(
      data.rows.value.map((row) => [row.id, row.on, row.category]),
    ).toEqual([
      ['transit', false, 'mobility'],
      ['parking', false, 'mobility'],
    ])
    expect(data.visible.value).toEqual([])
    expect(data.liveFeeds.value).toEqual([])
  })

  it('asks the catalog for geographic datasets in the language and category of the options', async () => {
    const { asked } = await start({ category: 'tourism' })
    const list = asked.find((url) => url.startsWith('/v1/datasets?'))!
    const query = new URLSearchParams(list.split('?')[1])
    expect(query.get('geospatial')).toBe('true')
    expect(query.get('pagenumber')).toBe('1')
    expect(query.get('pagesize')).toBe('50')
    expect(query.has('limit')).toBe(false)
    expect(query.has('cursor')).toBe(false)
    expect(query.get('sort')).toBe('title')
    expect(query.get('lang')).toBe('en')
    expect(query.get('category')).toBe('tourism')
  })

  it('draws a dataset that is on with the distributions of its merged map', async () => {
    const { data } = await start({ layers: ['transit'] })
    expect(data.visible.value).toEqual(['transit', 'transit.gtfs'])
    expect(data.layers.value[0]!.children?.map((child) => child.id)).toEqual([
      'transit.gtfs',
    ])
  })

  it('lists every distribution of a dataset under its row: feeds and drawn ones switch or follow, the rest cannot be drawn', async () => {
    const { data } = await start({
      layers: ['transit'],
      catalogSite: 'https://discovery.example/',
    })
    const [row] = data.rows.value
    expect(
      row!.children.map((child) => [
        child.id,
        child.title,
        child.control,
        child.on,
        child.href,
      ]),
    ).toEqual([
      [
        'transit.rt',
        'Vehicles',
        'switch',
        false,
        'https://discovery.example/distributions/transit.rt',
      ],
      [
        'transit.gtfs',
        'GTFS',
        'with-dataset',
        true,
        'https://discovery.example/distributions/transit.gtfs',
      ],
      [
        'transit.pb',
        'Protobuf',
        'none',
        false,
        'https://discovery.example/distributions/transit.pb',
      ],
    ])
    expect(row!.onMap).toBe(1)
  })

  it('has no page to open without a catalog site, and counts what is on the map', async () => {
    const { data } = await start({ layers: ['transit', 'transit.rt'] })
    const [row] = data.rows.value
    expect(row!.children.map((child) => child.href)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    expect(row!.onMap).toBe(2)
  })

  it('reads a live distribution the options name, beside its dataset, and starts its feed', async () => {
    const { data } = await start({ layers: ['transit', 'transit.rt'] })
    expect(data.liveFeeds.value).toEqual([
      {
        layerId: 'transit.rt',
        url: 'https://feed.example/vp',
        kind: 'gtfs-rt-json',
        intervalMs: 20_000,
      },
    ])
    expect(data.rows.value.map((row) => row.id)).toEqual(['transit', 'parking'])
    const live = data.rows.value[0]!.children[0]!
    expect(live).toMatchObject({ id: 'transit.rt', on: true, live: true })
    expect(live.color).toBeDefined()
  })

  it('turns a live feed on from the rail and off again, and its layer follows', async () => {
    const { data } = await start({ layers: ['transit'] })
    data.toggle('transit.rt')
    await flushPromises()
    expect(data.active.value).toEqual(['transit', 'transit.rt'])
    expect(data.liveFeeds.value.map((feed) => feed.layerId)).toEqual([
      'transit.rt',
    ])
    data.toggle('transit.rt')
    await flushPromises()
    expect(data.liveFeeds.value).toEqual([])
  })

  it('refuses the eleventh layer and says so, until one is switched off', async () => {
    const ids = Array.from({ length: 10 }, (_, index) => `unknown-${index}`)
    const { data } = await start({ layers: ids })
    expect(data.active.value).toHaveLength(10)
    expect(data.toggle('parking')).toBe(false)
    expect(data.refused.value).toBe(true)
    expect(data.active.value).not.toContain('parking')
    expect(data.toggle('unknown-0')).toBe(true)
    expect(data.refused.value).toBe(false)
  })

  it('shows a dataset the rail does not list when the options name it', async () => {
    const hidden = {
      ...parking,
      id: 'hidden',
      preview: { ...parking.preview, tiles: tiles('hidden.x') },
    }
    const { data } = await start(
      { layers: ['hidden'] },
      routes({ '/v1/datasets/hidden': () => json(hidden) }),
    )
    expect(data.rows.value.map((row) => row.id)).toEqual([
      'transit',
      'parking',
      'hidden',
    ])
    expect(data.rows.value[2]!.on).toBe(true)
  })

  it('reports a layer that cannot be read and keeps the others', async () => {
    const { data, errors } = await start({ layers: ['transit', 'gone.x'] })
    expect(data.failed.value).toEqual(['gone.x'])
    expect(errors).toHaveLength(1)
    expect(data.visible.value).toContain('transit')
  })

  it('reports a rail that cannot be read, and reads it again on request', async () => {
    let answer = 500
    const { data, errors } = await start(
      {},
      routes({
        '/v1/datasets': () =>
          answer === 200
            ? json({ items: [parking], total: 1 })
            : json({ title: 'x' }, answer),
      }),
    )
    expect(data.railState.value).toBe('error')
    expect(errors).toHaveLength(1)
    answer = 200
    await data.reloadRail()
    expect(data.railState.value).toBe('ready')
    expect(data.rows.value.map((row) => row.id)).toEqual(['parking'])
  })

  it('has no tools when the catalog cannot say, and no error for it', async () => {
    const { data, errors } = await start(
      {},
      routes({ '/v1/tools': () => json({}, 500) }),
    )
    expect(data.tools.value).toEqual([])
    expect(errors).toEqual([])
  })

  it('reads a distribution for the tools of its details once', async () => {
    const { data, asked } = await start({})
    expect(await data.distribution('transit.rt')).toMatchObject({
      id: 'transit.rt',
    })
    await data.distribution('transit.rt')
    expect(
      asked.filter((url) => url === '/v1/distributions/transit.rt'),
    ).toHaveLength(1)
    expect(await data.distribution('missing.x')).toBeUndefined()
  })

  describe('a transit dataset, drawn as its routes and its stops', () => {
    const network = {
      ...transit,
      preview: {
        ...transit.preview,
        tiles: tiles('transit.gtfs'),
        layers: ['shapes', 'stops'],
      },
    }
    const split = () =>
      routes({
        '/v1/datasets': () => json({ items: [network, parking], total: 2 }),
        '/v1/datasets/transit': () => json(network),
      })

    it('is one row with a switch for each of its layers, and turning the dataset on draws both', async () => {
      const { data } = await start({ layers: ['transit'] }, split())
      expect(data.visible.value).toEqual([
        'transit/routes',
        'transit.gtfs',
        'transit/stops',
      ])
      const [row] = data.rows.value
      expect(row).toMatchObject({ id: 'transit', title: 'Public transport' })
      expect(row!.parts.map((part) => [part.id, part.title, part.on])).toEqual([
        ['transit/routes', 'Routes', true],
        ['transit/stops', 'Stops', true],
      ])
      expect(row!.children.map((child) => child.id)).toEqual([
        'transit.rt',
        'transit.gtfs',
        'transit.pb',
      ])
    })

    it('turns one layer off and on without touching the other', async () => {
      const { data } = await start({ layers: ['transit'] }, split())
      data.toggle('transit/stops')
      expect(data.active.value).toEqual(['transit/routes'])
      expect(data.visible.value).toEqual(['transit/routes', 'transit.gtfs'])
      data.toggle('transit/stops')
      expect(data.active.value).toEqual(['transit/routes', 'transit/stops'])
    })

    it('has one switch for the whole of it too', async () => {
      const { data } = await start({}, split())
      data.toggle('transit')
      expect(data.visible.value).toEqual([
        'transit/routes',
        'transit.gtfs',
        'transit/stops',
      ])
      data.toggle('transit')
      expect(data.active.value).toEqual([])
      expect(data.visible.value).toEqual([])
    })

    it('reads the dataset of a layer named on its own', async () => {
      const { data, asked } = await start(
        { layers: ['transit/stops'] },
        split(),
      )
      expect(data.visible.value).toEqual(['transit/stops', 'transit.gtfs'])
      expect(asked).toContain('/v1/datasets/transit')
      expect(asked.some((url) => url.includes('transit/stops'))).toBe(false)
    })
  })

  describe('a static distribution named beside a live one', () => {
    it('is drawn: its dataset is on for the map with only the named distribution shown', async () => {
      const { data } = await start({ layers: ['transit.gtfs', 'transit.rt'] })
      expect(data.visible.value).toEqual([
        'transit',
        'transit.gtfs',
        'transit.rt',
      ])
      expect(data.liveFeeds.value.map((feed) => feed.layerId)).toEqual([
        'transit.rt',
      ])
    })

    it('stands in the rail under its dataset, on, and the dataset is off', async () => {
      const { data } = await start({ layers: ['transit.gtfs', 'transit.rt'] })
      const [row] = data.rows.value
      expect(row).toMatchObject({ id: 'transit', on: false })
      expect(row!.children.map((child) => [child.id, child.on])).toEqual([
        ['transit.rt', true],
        ['transit.gtfs', true],
        ['transit.pb', false],
      ])
    })

    it('is drawn by itself when its dataset has no map of its own', async () => {
      const bare = { ...transit, preview: undefined }
      const { data } = await start(
        { layers: ['transit.gtfs'] },
        routes({
          '/v1/datasets': () => json({ items: [parking], total: 1 }),
          '/v1/datasets/transit': () => json(bare),
        }),
      )
      expect(data.visible.value).toEqual(['transit.gtfs'])
      expect(data.rows.value.map((row) => row.id)).toEqual([
        'parking',
        'transit.gtfs',
      ])
    })

    it('is drawn as its routes and its stops when an address from before the split names it', async () => {
      const bare = { ...transit, preview: undefined }
      const network = {
        ...gtfs,
        enhancement: {
          facts: [],
          preview: { ...transit.preview, layers: ['shapes', 'stops'] },
        },
      }
      const { data } = await start(
        { layers: ['transit.gtfs'] },
        routes({
          '/v1/datasets': () => json({ items: [parking], total: 1 }),
          '/v1/datasets/transit': () => json(bare),
          '/v1/distributions/transit.gtfs': () => json(network),
        }),
      )
      expect(data.visible.value).toEqual([
        'transit.gtfs/routes',
        'transit.gtfs/stops',
      ])
      const row = data.rows.value.find((item) => item.id === 'transit.gtfs')
      expect(row).toMatchObject({ on: true })
      expect(row!.parts.map((part) => [part.id, part.on])).toEqual([
        ['transit.gtfs/routes', true],
        ['transit.gtfs/stops', true],
      ])
      expect(row!.parts[1]!.marker).toEqual({ symbol: 'stop' })
    })

    it('draws every distribution once the dataset itself is switched on', async () => {
      const { data } = await start({ layers: ['transit.gtfs'] })
      data.toggle('transit')
      expect(data.visible.value).toEqual(['transit', 'transit.gtfs'])
      data.toggle('transit.gtfs')
      expect(data.visible.value).toEqual(['transit', 'transit.gtfs'])
      data.toggle('transit')
      expect(data.visible.value).toEqual([])
    })
  })

  it('reads nothing again when an option that is not about the catalog is edited', async () => {
    const { data, asked, options } = await start({ layers: ['transit'] })
    await flushPromises()
    const before = asked.length
    options.value = { ...options.value, title: 'Another', zoom: 9 }
    await flushPromises()
    expect(asked).toHaveLength(before)
    expect(data.railState.value).toBe('ready')
  })

  it('reads the rail again when the category changes', async () => {
    const { asked, options } = await start({})
    const before = asked.length
    options.value = { ...options.value, category: 'tourism' }
    await flushPromises()
    expect(asked.length).toBeGreaterThan(before)
  })

  it('asks for no distribution by a dataset id', async () => {
    const { data, asked } = await start({})
    expect(await data.distribution('transit')).toBeUndefined()
    expect(asked.some((url) => url === '/v1/distributions/transit')).toBe(false)
  })

  it('reads the next pages of the rail by number, up to four, and never sends a limit', async () => {
    const asked: string[] = []
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      asked.push(`${url.pathname}${url.search}`)
      if (url.pathname !== '/v1/datasets') return json({ items: [] })
      const pagenumber = Number(url.searchParams.get('pagenumber'))
      const item = {
        ...parking,
        id: `p${pagenumber}`,
        preview: { ...parking.preview, tiles: tiles(`p${pagenumber}.x`) },
      }
      return json({ items: [item], total: 9, totalPages: 9, pagenumber })
    }) as typeof fetch
    const options = ref(resolveOptions({}, {}).options)
    const { value: data } = await withSetup(() =>
      useMapData({
        options,
        lang: ref('en'),
        entryTitles: ref(entryTitles),
        fetcher: ref(fetcher),
        onError: () => {},
      }),
    )
    const lists = asked.filter((url) => url.startsWith('/v1/datasets?'))
    expect(
      lists.map((url) =>
        new URLSearchParams(url.split('?')[1]).get('pagenumber'),
      ),
    ).toEqual(['1', '2', '3', '4'])
    expect(
      asked.some((url) => url.includes('limit') || url.includes('cursor')),
    ).toBe(false)
    expect(data.rows.value.map((row) => row.id)).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
    ])
  })

  it('stops at the last page', async () => {
    const asked: string[] = []
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      asked.push(url.search)
      return json({ items: [parking], total: 1, totalPages: 1, pagenumber: 1 })
    }) as typeof fetch
    const options = ref(resolveOptions({}, {}).options)
    await withSetup(() =>
      useMapData({
        options,
        lang: ref('en'),
        entryTitles: ref(entryTitles),
        fetcher: ref(fetcher),
        onError: () => {},
      }),
    )
    expect(
      asked.filter((search) => search.includes('geospatial')),
    ).toHaveLength(1)
  })
})
