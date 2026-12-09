import { describe, expect, it } from 'vitest'
import { parseDocument } from './document.ts'
import { migrateEntries } from './migrate.ts'
import { manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'

const databrowserOrigin = 'https://databrowser.example'
const context = { databrowserOrigin }

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const old = (over: Record<string, unknown> = {}) => ({
  id: 'links',
  type: 'odh-databrowser-links',
  options: {
    title: 'Databrowser',
    layout: 'grid',
    baseUrl: 'https://evil.example',
    buttons: [
      { label: 'Parking', dataset: 'mobility/ParkingStation' },
      {
        label: 'Hotels',
        dataset: 'tourism/Accommodation',
        filters: [{ field: 'Active', operator: 'eq', value: 'true' }],
        columns: ['Id'],
        sort: '-Id',
      },
      {
        label: 'Big',
        dataset: 'tourism/Accommodation',
        rawFilter: 'ge(Beds,100)',
      },
    ],
  },
  layout: { lg: cell(4, 3, 8, 3), md: cell(0, 6, 6, 3), xs: cell(0, 9, 2, 3) },
  ...over,
})

describe('migrateEntries', () => {
  it('drops a widget the console no longer offers, such as Your access, and keeps the others', () => {
    const tokens = { id: 'w-tokens', type: 'console.tokens' }
    expect(
      migrateEntries([{ id: 'w-access', type: 'console.access' }, tokens]),
    ).toEqual([tokens])
  })

  it('drops My tools, which the side menu carries now', () => {
    const tokens = { id: 'w-tokens', type: 'console.tokens' }
    expect(
      migrateEntries([{ id: 'w-tools', type: 'console.tools' }, tokens]),
    ).toEqual([tokens])
  })

  it('makes one link widget of each button, the first with the id of the old widget', () => {
    const out = migrateEntries([old()], context) as {
      id: string
      type: string
    }[]
    expect(out.map((entry) => entry.id)).toEqual([
      'links',
      'links-2',
      'links-3',
    ])
    expect(new Set(out.map((entry) => entry.type))).toEqual(
      new Set(['console.link']),
    )
  })

  it('keeps what a button said as the title of its tile and the address it opens, and drops what only the old widget had', () => {
    const [first, second, third] = migrateEntries([old()], context) as {
      options: Record<string, unknown>
    }[]
    expect(first!.options).toEqual({
      title: 'Parking',
      description: '',
      label: '',
      url: 'https://databrowser.example/dataset/table/mobility/ParkingStation',
    })
    expect(second!.options).toMatchObject({
      title: 'Hotels',
      url: 'https://databrowser.example/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id&rawsort=-Id',
    })
    expect(third!.options.url).toBe(
      'https://databrowser.example/dataset/table/tourism/Accommodation?rawfilter=ge(Beds,100)',
    )
    expect(JSON.stringify(first)).not.toContain('evil.example')
  })

  it('leaves an entry as it was where no address can be built, so a later read with an origin loses nothing', () => {
    const entry = old()
    expect(migrateEntries([entry])).toEqual([entry])
    const hotels = {
      id: 'hotels',
      type: 'console.databrowser-link',
      options: {
        label: 'Hotels',
        dataset: 'tourism/Accommodation',
        filters: [{ field: 'Active', operator: 'eq', value: 'true' }],
        columns: ['Id'],
        sort: '-Id',
      },
      layout: {},
    }
    expect(migrateEntries([hotels])).toEqual([hotels])
    const later = migrateEntries(migrateEntries([hotels]), context) as {
      options: Record<string, unknown>
    }[]
    expect(later[0]!.options.url).toBe(
      'https://databrowser.example/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id&rawsort=-Id',
    )
    const notATable = {
      ...hotels,
      options: { label: 'x', dataset: '../etc' },
    }
    expect(migrateEntries([notATable], context)).toEqual([notATable])
  })

  it('does not trip over filters and columns that are not what they should be', () => {
    const odd = old({
      options: {
        buttons: [
          {
            label: 'x',
            dataset: 'a/b',
            filters: [1, null, { field: 3 }],
            columns: [4],
          },
        ],
      },
    })
    const [first] = migrateEntries([odd], context) as {
      options: Record<string, unknown>
    }[]
    expect(first!.options.url).toBe(
      'https://databrowser.example/dataset/table/a/b',
    )
  })

  it('places the links where the old widget was, row by row, on every breakpoint', () => {
    const out = migrateEntries([old()], context) as {
      layout: Record<string, ReturnType<typeof cell>>
    }[]
    expect(out.map((entry) => entry.layout.lg)).toEqual([
      cell(4, 3, 4, 3),
      cell(8, 3, 4, 3),
      cell(4, 6, 4, 3),
    ])
    expect(out.map((entry) => entry.layout.xs)).toEqual([
      cell(0, 9, 1, 3),
      cell(1, 9, 1, 3),
      cell(0, 12, 1, 3),
    ])
  })

  it('keeps the pin record on the first link only', () => {
    const pinned = { tool: 'databrowser', kind: 'table-view', at: 'x' }
    const out = migrateEntries([old({ pinned })], context) as {
      pinned?: unknown
    }[]
    expect(out[0]!.pinned).toEqual(pinned)
    expect(out[1]).not.toHaveProperty('pinned')
  })

  it('leaves nothing for a widget without buttons, and other widgets alone', () => {
    const other = { id: 't', type: 'console.tokens', options: {}, layout: {} }
    expect(migrateEntries([old({ options: { buttons: [] } }), other])).toEqual([
      other,
    ])
    expect(migrateEntries([old({ options: 'damaged' })])).toEqual([])
  })

  it('reads at most the eight buttons the old widget allowed', () => {
    const buttons = Array.from({ length: 12 }, (_, i) => ({
      label: `b${i}`,
      dataset: 'a/b',
    }))
    expect(
      migrateEntries([old({ options: { buttons } })], context),
    ).toHaveLength(8)
  })
})

describe('migrateEntries and the title the person gave the old widget', () => {
  const named = (title: string, count: number) =>
    old({
      options: {
        title,
        buttons: Array.from({ length: count }, (_, i) => ({
          label: `b${i}`,
          dataset: 'a/b',
        })),
      },
    })

  it('puts the title on the link when there is one button', () => {
    const out = migrateEntries([named('Tables I open', 1)], context) as {
      type: string
      options: Record<string, unknown>
    }[]
    expect(out).toHaveLength(1)
    expect(out[0]!.options).toMatchObject({
      title: 'Tables I open',
      label: 'b0',
    })
  })

  it('makes a section title over the links when there are several, and moves the links down a row', () => {
    const out = migrateEntries([named('Tables I open', 3)], context) as {
      id: string
      type: string
      options: Record<string, unknown>
      layout: Record<string, ReturnType<typeof cell>>
    }[]
    expect(out.map((entry) => entry.type)).toEqual([
      'console.section-title',
      'console.link',
      'console.link',
      'console.link',
    ])
    expect(out[0]).toMatchObject({
      id: 'links-title',
      options: { title: 'Tables I open', description: '' },
    })
    expect(out[0]!.layout.lg).toEqual(cell(4, 3, 8, 1))
    expect(out[0]!.layout.xs).toEqual(cell(0, 9, 2, 1))
    expect(out[1]!.id).toBe('links')
    expect(out[1]!.layout.lg).toEqual(cell(4, 4, 4, 3))
    expect(out[1]!.options).toMatchObject({ title: 'b0', label: '' })
  })

  it('drops the default title and an empty one', () => {
    for (const title of ['Databrowser', '', '   ']) {
      const out = migrateEntries([named(title, 2)], context) as {
        type: string
      }[]
      expect(out.map((entry) => entry.type)).toEqual([
        'console.link',
        'console.link',
      ])
    }
  })
})

describe('parseDocument with a dashboard saved before links were widgets of their own', () => {
  const raw = (widgets: unknown[], custom: string[] = []) => ({
    schema: 1,
    updatedAt: '2026-11-20T09:12:00.000Z',
    custom,
    widgets,
  })

  it('reads each button as a link widget the console knows, with options corrected', () => {
    const result = parseDocument(raw([old()]), undefined, { databrowserOrigin })
    if (!result.ok) throw new Error(result.reason)
    const { widgets } = result.doc
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.link',
      'console.link',
      'console.link',
    ])
    expect(widgets.map((widget) => widget.options.title)).toEqual([
      'Parking',
      'Hotels',
      'Big',
    ])
    // Nothing is above them, so the layout closes the gap the old widget left.
    expect(widgets[0]!.layout.lg).toMatchObject({ x: 4, y: 0, w: 4, h: 3 })
  })

  it('keeps the places of the other widgets and does not overlap a link with the widget below it', () => {
    const below = {
      id: 'below',
      type: 'console.tokens',
      options: {},
      layout: {
        lg: cell(0, 6, 4, 3),
        md: cell(0, 9, 3, 3),
        xs: cell(0, 12, 1, 3),
      },
    }
    const result = parseDocument(raw([old(), below]), undefined, {
      databrowserOrigin,
    })
    if (!result.ok) throw new Error(result.reason)
    const lg = result.doc.widgets.map((widget) => widget.layout.lg)
    for (const [i, a] of lg.entries()) {
      for (const b of lg.slice(i + 1)) {
        const apart =
          a.x + a.w <= b.x ||
          b.x + b.w <= a.x ||
          a.y + a.h <= b.y ||
          b.y + b.h <= a.y
        expect(apart, `${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBe(
          true,
        )
      }
    }
  })

  it('keeps a layout the person arranged by hand on a narrower grid', () => {
    const result = parseDocument(raw([old()], ['xs']), undefined, {
      databrowserOrigin,
    })
    if (!result.ok) throw new Error(result.reason)
    expect(result.doc.custom).toEqual(['xs'])
    expect(result.doc.widgets.map((widget) => widget.layout.xs)).toEqual([
      cell(0, 0, 1, 3),
      cell(1, 0, 1, 3),
      cell(0, 3, 1, 3),
    ])
  })
})

describe('migrateEntries of a link that was to a table', () => {
  const tableLink = (options: Record<string, unknown>) => ({
    id: 'hotels',
    type: 'console.databrowser-link',
    options,
    layout: {
      lg: cell(0, 0, 4, 2),
      md: cell(0, 0, 3, 2),
      xs: cell(0, 0, 1, 2),
    },
    pinned: { tool: 'databrowser', kind: 'custom-view', at: 'x' },
  })

  it('becomes a link to the address of the table, in the same place, with its title and pin', () => {
    const [out] = migrateEntries(
      [
        tableLink({
          title: 'Stays',
          label: 'Hotels',
          dataset: 'tourism/Accommodation',
          filters: [{ field: 'Active', operator: 'eq', value: 'true' }],
          columns: ['Id'],
          sort: '',
        }),
      ],
      context,
    ) as Record<string, unknown>[]
    expect(out).toMatchObject({
      id: 'hotels',
      type: 'console.link',
      options: {
        title: 'Stays',
        description: '',
        label: 'Hotels',
        url: 'https://databrowser.example/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&fields=Id',
      },
      layout: { lg: cell(0, 0, 4, 2) },
      pinned: { tool: 'databrowser', kind: 'custom-view', at: 'x' },
    })
  })

  it('is read by parseDocument as a link the console knows', () => {
    const result = parseDocument(
      {
        schema: 1,
        updatedAt: '2026-11-20T09:12:00.000Z',
        custom: [],
        widgets: [
          tableLink({
            title: '',
            label: 'Hotels',
            dataset: 'tourism/Accommodation',
          }),
        ],
      },
      undefined,
      { databrowserOrigin },
    )
    if (!result.ok) throw new Error(result.reason)
    expect(result.doc.widgets.map((widget) => widget.type)).toEqual([
      'console.link',
    ])
    expect(result.doc.widgets[0]!.options.url).toBe(
      'https://databrowser.example/dataset/table/tourism/Accommodation',
    )
  })
})

describe('migrateEntries of buttons without an address to build', () => {
  const list = (buttons: Record<string, unknown>[]) =>
    old({ options: { buttons } })
  const valid = { label: 'Parking', dataset: 'mobility/ParkingStation' }
  const empty = { label: 'Soon', dataset: '' }
  const bad = {
    label: 'Odd',
    dataset: '../etc',
    filters: [{ field: 'A', operator: 'eq', value: '1' }],
    sort: '-A',
  }

  it('turns a button with no table into a link that asks for its address', () => {
    const [out] = migrateEntries([list([empty])], context) as {
      type: string
      options: Record<string, unknown>
    }[]
    expect(out!.type).toBe('console.link')
    expect(out!.options).toMatchObject({ title: 'Soon', url: '' })
    const alone = {
      id: 'x',
      type: 'console.databrowser-link',
      options: { label: 'Soon', dataset: '' },
      layout: {},
    }
    expect(
      (migrateEntries([alone], context) as { type: string }[])[0]!.type,
    ).toBe('console.link')
  })

  it('migrates the working buttons of a list beside one with no table', () => {
    const out = migrateEntries([list([valid, empty])], context) as {
      id: string
      type: string
    }[]
    expect(out.map((entry) => [entry.id, entry.type])).toEqual([
      ['links', 'console.link'],
      ['links-2', 'console.link'],
    ])
  })

  it('keeps the buttons that cannot be converted in a smaller list below the links, and hides no working one', () => {
    const out = migrateEntries([list([bad, valid, empty])], context) as {
      id: string
      type: string
      options: Record<string, unknown>
      layout: Record<string, ReturnType<typeof cell>>
    }[]
    expect(out.map((entry) => [entry.id, entry.type])).toEqual([
      ['links', 'console.link'],
      ['links-2', 'console.link'],
      ['links-rest', 'odh-databrowser-links'],
    ])
    expect(out[2]!.options.buttons).toEqual([bad])
    expect(out[2]!.layout.lg).toEqual(cell(4, 6, 8, 3))
    const again = migrateEntries(out, context) as { id: string }[]
    expect(again.map((entry) => entry.id)).toEqual(out.map((e) => e.id))
  })

  it('is read by parseDocument with the smaller list kept intact', () => {
    const result = parseDocument(
      {
        schema: 1,
        updatedAt: '2026-11-20T09:12:00.000Z',
        custom: [],
        widgets: [list([bad, valid])],
      },
      undefined,
      { databrowserOrigin },
    )
    if (!result.ok) throw new Error(result.reason)
    const { widgets } = result.doc
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.link',
      'odh-databrowser-links',
    ])
    expect(widgets[1]!.options.buttons).toEqual([bad])
  })

  it('leaves a whole list as it was where nothing can be converted', () => {
    const entry = list([bad])
    expect(migrateEntries([entry], context)).toEqual([entry])
    const named = list([valid])
    expect(migrateEntries([named])).toEqual([named])
  })
})

// The tag of the map and its options survived the move to the webcomponent store (MAP-1405): what
// an older console stored is read as it was, and nothing in it is lost or corrected away.
describe('a map widget stored before the map came from the store', () => {
  const stored = {
    id: 'map',
    type: 'odh-map-view',
    options: {
      title: 'Parking and charging',
      lng: 11.35,
      lat: 46.5,
      zoom: 9,
      layers: ['parking-stations', 'charging-stations', 'sta-public-transport'],
      rail: 'collapsed',
      category: 'mobility',
    },
    layout: {
      lg: cell(0, 0, 8, 6),
      md: cell(0, 0, 6, 6),
      xs: cell(0, 0, 2, 6),
    },
    pinned: { tool: 'catalog', kind: 'map', at: '2026-11-01T10:00:00.000Z' },
  }

  it('passes through the migration untouched', () => {
    expect(migrateEntries([stored], context)).toEqual([stored])
  })

  it('keeps every option it had, and gains only the defaults of the new ones', () => {
    const map = manifestById('odh-map-view')!
    const { options, errors } = storedOptions(map, stored.options)
    expect(errors).toEqual([])
    expect(options).toMatchObject(stored.options)
    expect(options).toMatchObject({
      detail: 'panel',
      tools: [],
      cluster: '',
      marker: 'pin',
      attribution: 'auto',
    })
  })

  it('is read from a stored document with its place and pin', () => {
    const parsed = parseDocument(
      {
        schema: 1,
        updatedAt: '2026-11-01T10:00:00.000Z',
        custom: ['lg'],
        widgets: [stored],
      },
      undefined,
      { databrowserOrigin },
    )
    if (!parsed.ok) throw new Error(parsed.reason)
    const { doc } = parsed
    expect(doc.widgets).toHaveLength(1)
    expect(doc.widgets[0]).toMatchObject({
      id: 'map',
      type: 'odh-map-view',
      pinned: stored.pinned,
      options: stored.options,
    })
    expect(doc.widgets[0]!.layout.lg).toEqual(cell(0, 0, 8, 6))
  })
})
