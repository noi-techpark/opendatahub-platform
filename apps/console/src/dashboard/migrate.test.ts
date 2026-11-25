import { describe, expect, it } from 'vitest'
import { parseDocument } from './document.ts'
import { migrateEntries } from './migrate.ts'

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
  it('makes one link widget of each button, the first with the id of the old widget', () => {
    const out = migrateEntries([old()]) as { id: string; type: string }[]
    expect(out.map((entry) => entry.id)).toEqual([
      'links',
      'links-2',
      'links-3',
    ])
    expect(new Set(out.map((entry) => entry.type))).toEqual(
      new Set(['console.databrowser-link']),
    )
  })

  it('keeps what a button said and drops what only the old widget had', () => {
    const [first, second] = migrateEntries([old()]) as {
      options: Record<string, unknown>
    }[]
    expect(first!.options).toEqual({
      title: '',
      label: 'Parking',
      dataset: 'mobility/ParkingStation',
      filters: [],
      rawFilter: '',
      columns: [],
      sort: '',
    })
    expect(second!.options).toMatchObject({
      label: 'Hotels',
      filters: [{ field: 'Active', operator: 'eq', value: 'true' }],
      columns: ['Id'],
      sort: '-Id',
    })
    expect(first!.options).not.toHaveProperty('baseUrl')
  })

  it('places the links where the old widget was, row by row, on every breakpoint', () => {
    const out = migrateEntries([old()]) as {
      layout: Record<string, ReturnType<typeof cell>>
    }[]
    expect(out.map((entry) => entry.layout.lg)).toEqual([
      cell(4, 3, 4, 2),
      cell(8, 3, 4, 2),
      cell(4, 5, 4, 2),
    ])
    expect(out.map((entry) => entry.layout.xs)).toEqual([
      cell(0, 9, 1, 2),
      cell(1, 9, 1, 2),
      cell(0, 11, 1, 2),
    ])
  })

  it('keeps the pin record on the first link only', () => {
    const pinned = { tool: 'databrowser', kind: 'table-view', at: 'x' }
    const out = migrateEntries([old({ pinned })]) as { pinned?: unknown }[]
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
    expect(migrateEntries([old({ options: { buttons } })])).toHaveLength(8)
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
    const out = migrateEntries([named('Tables I open', 1)]) as {
      type: string
      options: Record<string, unknown>
    }[]
    expect(out).toHaveLength(1)
    expect(out[0]!.options.title).toBe('Tables I open')
  })

  it('makes a section title over the links when there are several, and moves the links down a row', () => {
    const out = migrateEntries([named('Tables I open', 3)]) as {
      id: string
      type: string
      options: Record<string, unknown>
      layout: Record<string, ReturnType<typeof cell>>
    }[]
    expect(out.map((entry) => entry.type)).toEqual([
      'console.section-title',
      'console.databrowser-link',
      'console.databrowser-link',
      'console.databrowser-link',
    ])
    expect(out[0]).toMatchObject({
      id: 'links-title',
      options: { title: 'Tables I open', description: '' },
    })
    expect(out[0]!.layout.lg).toEqual(cell(4, 3, 8, 1))
    expect(out[0]!.layout.xs).toEqual(cell(0, 9, 2, 1))
    expect(out[1]!.id).toBe('links')
    expect(out[1]!.layout.lg).toEqual(cell(4, 4, 4, 2))
    expect(out[1]!.options.title).toBe('')
  })

  it('drops the default title and an empty one', () => {
    for (const title of ['Databrowser', '', '   ']) {
      const out = migrateEntries([named(title, 2)]) as { type: string }[]
      expect(out.map((entry) => entry.type)).toEqual([
        'console.databrowser-link',
        'console.databrowser-link',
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
    const result = parseDocument(raw([old()]))
    if (!result.ok) throw new Error(result.reason)
    const { widgets } = result.doc
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.databrowser-link',
      'console.databrowser-link',
      'console.databrowser-link',
    ])
    expect(widgets.map((widget) => widget.options.label)).toEqual([
      'Parking',
      'Hotels',
      'Big',
    ])
    // Nothing is above them, so the layout closes the gap the old widget left.
    expect(widgets[0]!.layout.lg).toMatchObject({ x: 4, y: 0, w: 4, h: 2 })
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
    const result = parseDocument(raw([old(), below]))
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
    const result = parseDocument(raw([old()], ['xs']))
    if (!result.ok) throw new Error(result.reason)
    expect(result.doc.custom).toEqual(['xs'])
    expect(result.doc.widgets.map((widget) => widget.layout.xs)).toEqual([
      cell(0, 0, 1, 2),
      cell(1, 0, 1, 2),
      cell(0, 2, 1, 2),
    ])
  })
})
