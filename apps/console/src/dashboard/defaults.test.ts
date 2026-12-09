import { describe, expect, it } from 'vitest'
import { defaultsContent, standardWidgets } from '../../test/defaults.ts'
import { defaultWidgets } from './defaults.ts'
import { breakpoints } from './types.ts'
import type { PlacedWidget } from './types.ts'

const at = (widgets: PlacedWidget[], id: string) =>
  widgets.find((widget) => widget.id === id)!

describe('defaultWidgets', () => {
  it('is the changelog, the tokens and two figures on top, then the usage, the datasets and what is new under their headings', () => {
    expect(standardWidgets().map((widget) => widget.type)).toEqual([
      'console.changelog',
      'console.tokens',
      'console.sample.requests',
      'console.sample.datasets-count',
      'console.section-title',
      'console.sample.rate-limit',
      'console.sample.success',
      'console.sample.requests-per-day',
      'console.section-title',
      'console.sample.datasets',
      'console.section-title',
      'console.sample.new-datasets',
      'console.link',
      'console.link',
    ])
  })

  it.each(['lg', 'md'] as const)(
    'fills every row of the %s grid, with no gap and no overlap',
    (breakpoint) => {
      const cols = breakpoints[breakpoint].cols
      const cells = standardWidgets().map((widget) => widget.layout[breakpoint])
      const rows = new Map<number, typeof cells>()
      for (const cell of cells) {
        rows.set(cell.y, [...(rows.get(cell.y) ?? []), cell])
      }
      let y = 0
      for (const [top, row] of [...rows].sort(([a], [b]) => a - b)) {
        expect(top, 'rows follow one another').toBe(y)
        let x = 0
        for (const cell of row.sort((a, b) => a.x - b.x)) {
          expect(cell.x, `a cell of the row at ${top}`).toBe(x)
          x += cell.w
        }
        expect(x, `the row at ${top} is full`).toBe(cols)
        expect(new Set(row.map((cell) => cell.h)).size).toBe(1)
        y += row[0]!.h
      }
    },
  )

  it('puts the four figures two to a row on a phone, and the rest across it, the links one to a half', () => {
    const widgets = standardWidgets()
    const phone = (id: string) => at(widgets, id).layout.xs
    for (const id of [
      'w-requests',
      'w-rate-limit',
      'w-success',
      'w-datasets-count',
      'w-docs',
      'w-request',
    ]) {
      expect(phone(id).w, id).toBe(1)
    }
    for (const id of [
      'w-usage',
      'w-requests-per-day',
      'w-tokens',
      'w-datasets-list',
      'w-changelog',
      'w-new-datasets',
    ]) {
      expect(phone(id).w, id).toBe(2)
    }
  })

  it('keeps the changelog and the tokens four rows tall, the changelog at three entries, so the figures under them show on a laptop screen', () => {
    const widgets = standardWidgets()
    expect(at(widgets, 'w-changelog').layout.lg).toMatchObject({ y: 0, h: 4 })
    expect(at(widgets, 'w-tokens').layout.lg).toMatchObject({ y: 0, h: 4 })
    expect(at(widgets, 'w-requests').layout.lg).toMatchObject({ y: 4 })
    expect(at(widgets, 'w-changelog').options).toMatchObject({ limit: '3' })
  })

  it('writes the headings and links in the words and addresses it is given', () => {
    const widgets = standardWidgets()
    expect(at(widgets, 'w-usage').options).toMatchObject({
      title: 'My usage',
      description: 'Calls in the last 30 days.',
    })
    expect(at(widgets, 'w-docs').options).toMatchObject({
      title: 'API documentation',
      label: 'Open docs',
      url: 'https://docs.example',
    })
    expect(at(widgets, 'w-request').options).toMatchObject({
      label: 'Request data',
      url: 'mailto:help@example.org?subject=Data',
    })
  })

  it('builds the same dashboard again from the same words', () => {
    expect(defaultWidgets(defaultsContent)).toEqual(standardWidgets())
  })
})
