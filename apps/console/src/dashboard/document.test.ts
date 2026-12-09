import { describe, expect, it } from 'vitest'
import {
  MAX_DOCUMENT_BYTES,
  documentBytes,
  parseDocument,
  serialize,
} from './document.ts'
import { MAX_WIDGETS } from './types.ts'
import type { DashboardDoc, PlacedWidget, WidgetManifest } from './types.ts'

const links: WidgetManifest = {
  source: 'webcomponent',
  id: 'odh-links',
  tag: 'odh-links',
  version: '1.0.0',
  delivery: 'packaged',
  scripts: [{ url: '/widgets/odh-links@1.0.0.js', integrity: 'sha384-x' }],
  title: 'Links',
  description: '',
  category: 'shortcuts',
  defaultSize: { w: 6, h: 3 },
  minSize: { w: 3, h: 2 },
  options: {
    type: 'object',
    properties: {
      title: { type: 'string', default: '', maxLength: 10 },
      rows: { type: 'number', minimum: 1, maximum: 5, default: 2 },
      apiBase: { type: 'string', default: 'https://safe', 'x-hidden': true },
    },
  },
}
const lookup = (id: string) => (id === links.id ? links : undefined)

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const widget = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  type: 'odh-links',
  options: {},
  layout: {
    lg: cell(0, 0, 6, 3),
    md: cell(0, 0, 3, 3),
    xs: cell(0, 0, 2, 3),
  },
  ...over,
})
const doc = (widgets: unknown[], over: Record<string, unknown> = {}) => ({
  schema: 1,
  updatedAt: '2026-11-20T09:12:00.000Z',
  custom: [],
  widgets,
  ...over,
})

function parsed(raw: unknown): DashboardDoc {
  const result = parseDocument(raw, lookup)
  if (!result.ok) throw new Error(result.reason)
  return result.doc
}

describe('parseDocument', () => {
  it('reads what serialize wrote', () => {
    const written = serialize(
      [widget('a') as unknown as PlacedWidget],
      [],
      new Date('2026-11-25T08:00:00Z'),
    )
    const back = parsed(JSON.parse(JSON.stringify(written)))
    expect(back.widgets[0]).toMatchObject({ id: 'a', type: 'odh-links' })
    expect(back.updatedAt).toBe('2026-11-25T08:00:00.000Z')
  })

  it.each([
    ['null', null],
    ['an array', []],
    ['no widgets list', { schema: 1 }],
    ['widgets that are not a list', { schema: 1, widgets: {} }],
  ])('refuses %s as malformed', (_name, raw) => {
    expect(parseDocument(raw, lookup)).toEqual({
      ok: false,
      reason: 'malformed',
    })
  })

  it('refuses a document of another schema instead of guessing', () => {
    expect(parseDocument({ ...doc([]), schema: 2 }, lookup)).toEqual({
      ok: false,
      reason: 'unsupported',
    })
  })

  it('corrects options against the schema and never stores hidden ones', () => {
    const out = parsed(
      doc([
        widget('a', {
          options: {
            title: 'a title that is far too long',
            rows: 99,
            apiBase: 'https://evil.example',
            extra: true,
          },
        }),
      ]),
    )
    expect(out.widgets[0]!.options).toEqual({ title: 'a title th', rows: 5 })
  })

  it('keeps an unknown widget and its options so nothing is lost if it returns', () => {
    const out = parsed(
      doc([widget('a', { type: 'odh-gone', options: { keep: 1 } })]),
    )
    expect(out.widgets[0]).toMatchObject({
      type: 'odh-gone',
      options: { keep: 1 },
    })
  })

  it('drops entries that are not widgets', () => {
    const out = parsed(doc([null, 'x', { id: 'a' }, widget('ok')]))
    expect(out.widgets.map((entry) => entry.id)).toEqual(['ok'])
  })

  it('drops a saved My tools widget and closes the gap it leaves', () => {
    const out = parsed(
      doc([
        widget('tools', {
          type: 'console.tools',
          layout: {
            lg: cell(0, 0, 8, 3),
            md: cell(0, 0, 6, 3),
            xs: cell(0, 0, 2, 3),
          },
        }),
        widget('below', {
          layout: {
            lg: cell(0, 3, 6, 3),
            md: cell(0, 3, 3, 3),
            xs: cell(0, 3, 2, 3),
          },
        }),
      ]),
    )
    expect(out.widgets.map((entry) => entry.id)).toEqual(['below'])
    expect(out.widgets[0]!.layout.lg.y).toBe(0)
  })

  it('gives a repeated id a new one', () => {
    const out = parsed(
      doc([widget('a'), widget('a', { layout: { lg: cell(6, 0, 6, 3) } })]),
    )
    expect(new Set(out.widgets.map((entry) => entry.id)).size).toBe(2)
  })

  it('keeps every widget of a document over the limit, so nothing is lost silently', () => {
    const many = Array.from({ length: MAX_WIDGETS + 5 }, (_, i) =>
      widget(`w${i}`),
    )
    expect(parsed(doc(many)).widgets).toHaveLength(MAX_WIDGETS + 5)
  })

  it('places a widget that has no cells by its default size and clamps wild ones', () => {
    const out = parsed(
      doc([
        widget('a', { layout: {} }),
        widget('b', { layout: { lg: cell(-3, -3, 40, 0) } }),
      ]),
    )
    for (const entry of out.widgets) {
      expect(entry.layout.lg.x).toBeGreaterThanOrEqual(0)
      expect(entry.layout.lg.x + entry.layout.lg.w).toBeLessThanOrEqual(12)
      expect(entry.layout.lg.h).toBeGreaterThanOrEqual(1)
    }
    expect(out.widgets[0]!.layout.lg.w).toBe(6)
  })

  it('keeps a hand-arranged breakpoint and derives the others from lg', () => {
    const out = parsed(
      doc(
        [
          widget('a', {
            layout: {
              lg: cell(0, 0, 8, 3),
              md: cell(0, 0, 6, 3),
              xs: cell(1, 0, 1, 5),
            },
          }),
        ],
        { custom: ['xs'] },
      ),
    )
    expect(out.custom).toEqual(['xs'])
    expect(out.widgets[0]!.layout.xs).toMatchObject({ w: 1, h: 5 })
    expect(out.widgets[0]!.layout.md.w).toBe(4)
  })

  it('does not trust a custom breakpoint that misses a widget', () => {
    const out = parsed(
      doc([widget('a'), widget('b', { layout: { lg: cell(6, 0, 6, 3) } })], {
        custom: ['xs', 'lg', 'nonsense'],
      }),
    )
    expect(out.custom).toEqual([])
  })

  it('keeps an empty dashboard empty', () => {
    expect(parsed(doc([])).widgets).toEqual([])
  })

  it('reads pins and ignores a damaged one', () => {
    const out = parsed(
      doc([
        widget('a', {
          pinned: { tool: 'databrowser', kind: 'table-view', at: 'x' },
        }),
        widget('b', { pinned: 7 }),
      ]),
    )
    expect(out.widgets[0]!.pinned).toEqual({
      tool: 'databrowser',
      kind: 'table-view',
      at: 'x',
    })
    expect(out.widgets[1]!.pinned).toBeUndefined()
  })
})

describe('cells nobody here computed', () => {
  it('reads a document with absurd cells without hanging, placing those widgets again', () => {
    const started = Date.now()
    const out = parsed(
      doc([
        widget('far', { layout: { lg: cell(0, 1e12, 4, 3) } }),
        widget('tall', { layout: { lg: cell(0, 0, 4, 1e7) } }),
        widget('nan', { layout: { lg: { x: 0, y: 0, w: NaN, h: 3 } } }),
        widget('ok', { layout: { lg: cell(0, 0, 6, 3) } }),
      ]),
    )
    expect(Date.now() - started).toBeLessThan(1000)
    const ok = out.widgets.find((entry) => entry.id === 'ok')!
    expect(ok.layout.lg).toMatchObject({ x: 0, y: 0, w: 6, h: 3 })
    for (const entry of out.widgets) {
      expect(entry.layout.lg.y).toBeLessThan(100)
      expect(entry.layout.lg.h).toBeLessThanOrEqual(24)
    }
    const others = out.widgets.filter((entry) => entry.id !== 'ok')
    expect(others.every((entry) => entry.layout.lg.y >= 3)).toBe(true)
  })

  it('keeps a stored size inside the widget limits', () => {
    const limited: WidgetManifest = {
      ...links,
      id: 'odh-limited',
      maxSize: { w: 8, h: 5 },
    }
    const both = (id: string) => (id === 'odh-limited' ? limited : lookup(id))
    const result = parseDocument(
      doc([
        widget('a', { type: 'odh-limited', layout: { lg: cell(0, 0, 12, 9) } }),
        widget('b', { layout: { lg: cell(0, 10, 1, 1) } }),
      ]),
      both,
    )
    expect(result.ok && result.doc.widgets[0]!.layout.lg).toMatchObject({
      w: 8,
      h: 5,
    })
    expect(result.ok && result.doc.widgets[1]!.layout.lg).toMatchObject({
      w: 3,
      h: 2,
    })
  })

  it('derives a custom layout again when one of its cells is not believable', () => {
    const out = parsed(
      doc(
        [
          widget('a', {
            layout: {
              lg: cell(0, 0, 6, 3),
              md: cell(0, 1e9, 3, 3),
              xs: cell(0, 0, 2, 3),
            },
          }),
        ],
        { custom: ['md', 'xs'] },
      ),
    )
    expect(out.custom).toEqual(['xs'])
    expect(out.widgets[0]!.layout.md.y).toBeLessThan(100)
  })
})

describe('document size', () => {
  it('holds 24 widgets with their three layouts far below the limit', () => {
    const widgets = Array.from({ length: MAX_WIDGETS }, (_, i) => ({
      ...widget(`w${i}`),
      options: { title: 'x'.repeat(80) },
    })) as unknown as PlacedWidget[]
    expect(documentBytes(serialize(widgets, []))).toBeLessThan(
      MAX_DOCUMENT_BYTES / 4,
    )
  })
})

describe('a widget of the webcomponent store', () => {
  const ref = {
    id: 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11',
    version: 'c577cd12',
    tag: 'carsharing-widget',
    integrity: [`sha384-${'Z'.repeat(64)}`],
    title: 'Carsharing',
  }
  const stored = (store: unknown, options: unknown = { language: 'de' }) => ({
    schema: 1,
    custom: [],
    widgets: [{ ...widget('s1'), type: 'store', store, options }],
  })
  const parsed = (raw: unknown) => {
    const result = parseDocument(raw)
    if (!result.ok) throw new Error('unreadable')
    return result.doc.widgets[0]!
  }

  it('keeps the version and the hashes the person confirmed, and flat options', () => {
    const read = parsed(
      stored(ref, { language: 'de', nested: { a: 1 }, 'on x': 'y' }),
    )
    expect(read.store).toEqual(ref)
    expect(read.options).toEqual({ language: 'de' })
  })

  it('drops a reference that is not believable, so the widget is not loaded', () => {
    expect(
      parsed(stored({ ...ref, integrity: 'sha384-x' })).store,
    ).toBeUndefined()
    expect(parsed(stored({ ...ref, tag: 'script' })).store).toBeUndefined()
    expect(parsed(stored({ ...ref, version: '../x' })).store).toBeUndefined()
  })

  it('takes no store reference on a trusted widget', () => {
    const result = parseDocument(
      { schema: 1, custom: [], widgets: [{ ...widget('w'), store: ref }] },
      lookup,
    )
    expect(result.ok && result.doc.widgets[0]!.store).toBeUndefined()
  })
})
