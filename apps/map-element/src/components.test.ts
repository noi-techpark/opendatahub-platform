import { mapElementMessages } from '@opendatahub/i18n'
import type { DetailAction } from '@opendatahub/catalog-ui'
import { mount } from '@vue/test-utils'
import { mapSymbolPaths } from 'opendatahub-vue-design/map'
import { describe, expect, it } from 'vitest'
import ClusterDetail from './ClusterDetail.vue'
import LayerRail from './LayerRail.vue'
import PlaceSearch from './PlaceSearch.vue'
import LiveStatus from './LiveStatus.vue'
import RecordDetail from './RecordDetail.vue'
import type { RailRow } from './use-map-data.ts'

const text = mapElementMessages.en

const row = (id: string, over: Partial<RailRow> = {}): RailRow => ({
  id,
  title: id,
  category: 'mobility',
  color: 'map-kind-1',
  initial: undefined,
  marker: undefined,
  live: false,
  on: false,
  control: 'switch',
  href: undefined,
  onMap: 0,
  parts: [],
  children: [],
  ...over,
})

const rail = (
  rows: RailRow[],
  state: 'loading' | 'ready' | 'error' = 'ready',
) =>
  mount(LayerRail, {
    props: {
      rows,
      state,
      text,
      active: rows.filter((r) => r.on).length,
      note: '',
    },
  })

describe('LayerRail', () => {
  const rows = [
    row('Parking', { on: true }),
    row('Weather', { category: 'environment' }),
    row('Transit', {
      children: [row('Vehicles', { live: true, color: undefined })],
    }),
  ]

  it('lists the datasets with their category and how many are on', () => {
    const view = rail(rows)
    expect(
      view.findAll('[data-row]').map((li) => li.attributes('data-row')),
    ).toEqual(['Parking', 'Weather', 'Transit'])
    expect(view.text()).toContain('Mobility')
    expect(view.text()).toContain('Environment')
    expect(view.text()).toContain('1 of 3 shown on the map')
  })

  it('gives a dataset drawn as its routes and its stops a switch for each, under its own, while it is on', async () => {
    const parts = [
      row('transit/routes', { title: 'Routes', on: true }),
      row('transit/stops', { title: 'Stops', on: false }),
    ]
    const view = rail([row('transit', { on: true, parts })])
    const boxes = view.findAll('li[data-row] input[type=checkbox]')
    expect(boxes).toHaveLength(3)
    await boxes[2]!.setValue(true)
    expect(view.emitted('toggle')).toEqual([['transit/stops']])
    expect(view.get('[data-row="transit/routes"]').text()).toBe('Routes')
    const off = rail([row('transit', { on: false, parts })])
    expect(off.find('[data-row="transit/routes"]').exists()).toBe(false)
  })

  it("draws the symbol of a part's marker in its swatch, and the letter of any other", () => {
    const parts = [
      row('transit/routes', { title: 'Routes', on: true, initial: 'R' }),
      row('transit/stops', {
        title: 'Stops',
        on: true,
        initial: 'S',
        marker: { symbol: 'stop' },
      }),
    ]
    const view = rail([row('transit', { on: true, parts })])
    const routes = view.get('[data-row="transit/routes"] span[style]')
    const stops = view.get('[data-row="transit/stops"] span[style]')
    expect(routes.text()).toBe('R')
    expect(routes.find('svg').exists()).toBe(false)
    expect(stops.text()).toBe('')
    expect(stops.get('path').attributes('d')).toBe(mapSymbolPaths.stop)
    expect(stops.attributes('style')).toContain('--color-map-kind-1')
  })

  it('stops the search at the length the address holds', () => {
    expect(rail(rows).get('input[type=search]').attributes('maxlength')).toBe(
      '80',
    )
  })

  it('searches by title and by category, and keeps a dataset whose feed matches', async () => {
    const view = rail(rows)
    await view.get('input[type=search]').setValue('environ')
    expect(
      view.findAll('[data-row]').map((li) => li.attributes('data-row')),
    ).toEqual(['Weather'])
    await view.get('input[type=search]').setValue('vehic')
    expect(
      view.findAll('[data-row]').map((li) => li.attributes('data-row')),
    ).toEqual(['Transit'])
    await view.get('input[type=search]').setValue('nothing')
    expect(view.text()).toContain('No dataset matches.')
  })

  it('shows the live feeds of a dataset only while the dataset or the feed is on', () => {
    expect(rail(rows).find('[data-row=Vehicles]').exists()).toBe(false)
    const on = [
      row('Transit', { on: true, children: [row('Vehicles', { live: true })] }),
    ]
    expect(rail(on).find('[data-row=Vehicles]').exists()).toBe(true)
    const feedOn = [
      row('Transit', { children: [row('Vehicles', { live: true, on: true })] }),
    ]
    expect(rail(feedOn).find('[data-row=Vehicles]').exists()).toBe(true)
  })

  it('lists every distribution of a dataset that is on, and says how many are on the map', () => {
    const view = rail([
      row('Transit', {
        on: true,
        onMap: 2,
        children: [
          row('Vehicles', { live: true, on: true }),
          row('Timetables', { control: 'with-dataset', on: true }),
          row('Alerts', { control: 'none', category: '' }),
        ],
      }),
    ])
    expect(view.text()).toContain('3 distributions · 2 on the map')
    expect(
      view.findAll('[data-row]').map((li) => li.attributes('data-row')),
    ).toEqual(['Transit', 'Vehicles', 'Timetables', 'Alerts'])
  })

  it('gives a distribution that cannot be drawn no switch, a muted note and its page', () => {
    const view = rail([
      row('Transit', {
        on: true,
        children: [
          row('Alerts', {
            control: 'none',
            href: 'https://catalog.example/distributions/transit.alerts',
          }),
        ],
      }),
    ])
    const alerts = view.get('[data-row=Alerts]')
    expect(alerts.find('input[type=checkbox]').exists()).toBe(false)
    expect(alerts.text()).toContain('Not on the map')
    const link = alerts.get('a')
    expect(link.text()).toBe('Open page')
    expect(link.attributes('href')).toBe(
      'https://catalog.example/distributions/transit.alerts',
    )
    expect(link.attributes('aria-label')).toBe('Open the page of Alerts')
  })

  it('draws a distribution of the dataset’s own map without a switch of its own', () => {
    const view = rail([
      row('Transit', {
        on: true,
        children: [row('Timetables', { control: 'with-dataset', on: true })],
      }),
    ])
    const timetables = view.get('[data-row=Timetables]')
    expect(timetables.find('input[type=checkbox]').exists()).toBe(false)
    expect(timetables.text()).toContain('Drawn with the dataset')
  })

  it('counts one distribution in the singular', () => {
    const view = rail([
      row('Transit', {
        on: true,
        children: [row('Alerts', { control: 'none' })],
      }),
    ])
    expect(view.text()).toContain('1 distribution · 0 on the map')
  })

  it('tells the page which row was switched, and offers to try again after a failure', async () => {
    const view = rail(rows)
    await view.findAll('input[type=checkbox]')[1]!.setValue(true)
    expect(view.emitted('toggle')).toEqual([['Weather']])
    const failed = rail([], 'error')
    expect(failed.text()).toContain('The datasets could not be loaded.')
    const retry = failed.findAll('button').find((b) => b.text() === 'Try again')
    await retry!.trigger('click')
    expect(failed.emitted('retry')).toHaveLength(1)
  })
})

describe('RecordDetail', () => {
  const record = {
    layerId: 'transit.rt',
    id: '490',
    title: '213',
    kind: 'stop',
    properties: { id: '490', route_id: '1-213', bearing: 40, empty: '' },
    geometry: {
      type: 'Point' as const,
      coordinates: [11, 46] as [number, number],
    },
  }
  const layer = { id: 'transit.rt', title: 'Vehicles', color: 'map-kind-2' }
  const action: DetailAction = {
    kind: 'tool',
    toolId: 'databrowser',
    label: 'Open in the Databrowser',
    href: 'https://databrowser.example/r/490',
  }

  it('shows the layer, the dataset it belongs to, the record and its attributes', () => {
    const view = mount(RecordDetail, {
      props: {
        record,
        layer,
        datasetTitle: 'Public transport',
        sourceTitle: undefined,
        actions: [],
        text,
      },
    })
    expect(view.get('h3').text()).toBe('213')
    expect(view.text()).toContain('Belongs to Public transport, Vehicles')
    expect(view.text()).toContain('Identifier')
    expect(view.text()).toContain('490')
    expect(view.text()).toContain('Route id')
    expect(view.text()).toContain('Bearing')
    expect(view.text()).not.toContain('Empty')
  })

  it('names the kind of a place only when it says more than its layer does', () => {
    const named = mount(RecordDetail, {
      props: {
        record,
        layer,
        datasetTitle: undefined,
        sourceTitle: undefined,
        actions: [],
        text,
      },
    })
    expect(named.findAll('span').some((tag) => tag.text() === 'stop')).toBe(
      true,
    )
    const same = mount(RecordDetail, {
      props: {
        record: { ...record, kind: 'transit.rt' },
        layer,
        datasetTitle: undefined,
        sourceTitle: undefined,
        actions: [],
        text,
      },
    })
    expect(
      same.findAll('span').some((tag) => tag.text() === 'transit.rt'),
    ).toBe(false)
  })

  it('opens each action in a new tab without handing over the opener, and tells the page first', async () => {
    const view = mount(RecordDetail, {
      props: {
        record,
        layer,
        datasetTitle: undefined,
        sourceTitle: undefined,
        actions: [action],
        text,
      },
    })
    const link = view.get('a')
    expect(link.attributes()).toMatchObject({
      href: 'https://databrowser.example/r/490',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
    link.element.addEventListener('click', (event) => event.preventDefault())
    await link.trigger('click')
    expect(view.emitted('navigate')?.[0]?.[0]).toEqual(action)
  })

  it('writes titles and values as text, never as markup', () => {
    const view = mount(RecordDetail, {
      props: {
        record: {
          ...record,
          title: '<img src=x onerror=alert(1)>',
          properties: { note: '<b>bold</b>' },
        },
        layer,
        datasetTitle: undefined,
        sourceTitle: undefined,
        actions: [],
        text,
      },
    })
    expect(view.find('img').exists()).toBe(false)
    expect(view.find('b').exists()).toBe(false)
    expect(view.text()).toContain('<b>bold</b>')
  })
})

describe('ClusterDetail', () => {
  it('counts the places, names each layer with its area actions and lists the known places', async () => {
    const action: DetailAction = {
      kind: 'area',
      label: 'Open these 3 places in the Databrowser',
      href: 'https://databrowser.example/d?bbox=1',
    }
    const view = mount(ClusterDetail, {
      props: {
        event: {
          count: 3,
          bbox: [1, 2, 3, 4],
          members: [{ id: 'a', title: 'Place A', layerId: 'p' }],
        } as never,
        groups: [
          { layerId: 'p', title: 'Parking', count: 3, actions: [action] },
        ],
        text,
      },
    })
    expect(view.text()).toContain('3 places')
    expect(view.text()).toContain('Parking: 3')
    expect(view.get('a').attributes('href')).toBe(
      'https://databrowser.example/d?bbox=1',
    )
    await view.get('ul button').trigger('click')
    expect(view.emitted('choose')).toEqual([['p', 'a']])
  })
})

describe('LiveStatus', () => {
  const line = (over: object) => ({
    layerId: 'a',
    title: 'Vehicles',
    state: 'ok' as const,
    count: 12,
    updatedAt: 1_000_000,
    reason: undefined,
    address: 'https://feed.example/vp',
    ...over,
  })
  const show = (lines: object[], now = 1_012_000) =>
    mount(LiveStatus, { props: { lines: lines as never, now, text } })
  const chip = (view: ReturnType<typeof show>) =>
    view.get('button[data-live-chip]')

  it('is one chip with the vehicles and the age, the feeds listed only when it is opened', async () => {
    const view = show([line({})])
    expect(chip(view).text()).toBe('Live · 12 vehicles · 12 s ago')
    expect(chip(view).attributes('aria-expanded')).toBe('false')
    expect(view.get('ul').attributes('style')).toContain('display: none')
    await chip(view).trigger('click')
    expect(chip(view).attributes('aria-expanded')).toBe('true')
    expect(chip(view).attributes('aria-controls')).toBe(
      view.get('ul').attributes('id'),
    )
    expect(view.get('ul').attributes('style') ?? '').not.toContain('none')
    expect(view.get('li').text()).toContain('Vehicles')
    expect(view.get('li').text()).toContain('12 vehicles · 12 s ago')
  })

  it('sums the feeds and ages them by the oldest answer', () => {
    const view = show([
      line({}),
      line({ layerId: 'b', count: 1, updatedAt: 1_005_000 }),
    ])
    expect(chip(view).text()).toBe('Live · 2 feeds · 13 vehicles · 12 s ago')
    expect(
      show([line({ count: 1 })], 1_000_500)
        .get('button')
        .text(),
    ).toBe('Live · 1 vehicle · just now')
    expect(show([line({})], 1_000_000 + 5 * 60_000).text()).toContain(
      '5 min ago',
    )
  })

  it('waits for the first answer', () => {
    const view = show([line({ state: 'waiting', updatedAt: undefined })])
    expect(chip(view).text()).toBe('Reading the feeds…')
  })

  it('announces its state politely and not the counts that change at every read', () => {
    const view = show([line({})])
    expect(view.get('[role="status"]').text()).toBe('Live')
    const failing = show([line({}), line({ layerId: 'b', state: 'error' })])
    expect(failing.get('[role="status"]').text()).toBe('1 feed not read')
  })

  it('warns on the chip of a feed that cannot be read, and gives the reason, the address and a retry in the list', async () => {
    const view = show([
      line({}),
      line({ layerId: 'b', state: 'error', reason: 'status' }),
    ])
    expect(chip(view).text()).toContain('1 feed not read')
    expect(chip(view).classes()).toContain('border-warning-dot')
    await chip(view).trigger('click')
    const failed = view.get('li[data-live="b"]')
    expect(failed.text()).toContain('Could not be read')
    expect(failed.text()).toContain('https://feed.example/vp')
    await failed.get('button').trigger('click')
    expect(view.emitted('refresh')).toEqual([['b']])
    expect(view.get('li[data-live="a"]').find('button').exists()).toBe(false)
  })

  it('says why a feed is not read', async () => {
    const reason = (value: string) =>
      show([line({ state: 'error', reason: value })])
        .get('li')
        .text()
    expect(reason('size')).toContain('Too big')
    expect(reason('format')).toContain('Not a vehicle feed')
  })

  it('closes on Escape and gives the focus back to the chip', async () => {
    const view = mount(LiveStatus, {
      props: { lines: [line({})] as never, now: 1_012_000, text },
      attachTo: document.body,
    })
    await chip(view).trigger('click')
    await view.get('ul').trigger('keydown', { key: 'Escape' })
    expect(chip(view).attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(chip(view).element)
    view.unmount()
  })
})

describe('PlaceSearch', () => {
  const place = (title: string, layerId: string, key: string) => ({
    key,
    layerId,
    id: key,
    title,
    type: 'point' as const,
    count: 1,
    position: [11, 46] as [number, number],
    screen: { x: 0, y: 0 },
    box: { x: 0, y: 0, width: 1, height: 1 },
  })
  const places = [
    place('213', 'vehicles', 'vehicles:1'),
    place('Stop 213', 'stops', 'stops:9'),
    { ...place('Cluster', 'stops', ''), type: 'cluster' as const },
  ]

  it('finds the places in view by title, names the layer of each and leaves clusters out', async () => {
    const view = mount(PlaceSearch, {
      props: {
        places,
        text,
        layerTitles: { vehicles: 'Vehicles', stops: 'Stops' },
      },
    })
    await view.get('input').setValue('213')
    const rows = view.findAll('ul button').map((button) => button.text())
    expect(rows).toEqual(['213 Vehicles', 'Stop 213 Stops'])
    expect(view.text()).toContain('2 in view')
    expect(view.emitted('highlight')?.at(-1)).toEqual([
      ['vehicles:1', 'stops:9'],
    ])
  })

  it('says when nothing matches, and hands the chosen place to the map', async () => {
    const view = mount(PlaceSearch, {
      props: { places, text, layerTitles: {} },
    })
    await view.get('input').setValue('zzz')
    expect(view.text()).toContain('No place in view matches.')
    await view.get('input').setValue('213')
    await view.get('ul button').trigger('click')
    expect(view.emitted('choose')?.[0]?.[0]).toMatchObject({
      key: 'vehicles:1',
    })
  })
})
