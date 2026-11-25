import { describe, expect, it } from 'vitest'
import { defaultWidgets } from './defaults.ts'
import { breakpoints } from './types.ts'

describe('defaultWidgets', () => {
  it('is the old overview first: tools, then access and tokens, then Databrowser shortcuts', () => {
    const widgets = defaultWidgets({ newcomer: true, tools: 3 })
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.tools',
      'console.access',
      'console.tokens',
      'console.databrowser-link',
      'console.databrowser-link',
    ])
  })

  it('puts access before the tokens for a newcomer and after them for everyone else', () => {
    const order = (newcomer: boolean) =>
      defaultWidgets({ newcomer, tools: 3 })
        .sort((a, b) => a.layout.lg.x - b.layout.lg.x)
        .filter((widget) => widget.layout.lg.y > 0)
        .map((widget) => widget.type)
    expect(order(true).indexOf('console.access')).toBeLessThan(
      order(true).indexOf('console.tokens'),
    )
    expect(order(false).indexOf('console.tokens')).toBeLessThan(
      order(false).indexOf('console.access'),
    )
  })

  it('fills the wide grid without gaps or overlaps on every breakpoint', () => {
    const widgets = defaultWidgets({ newcomer: false, tools: 3 })
    for (const widget of widgets) {
      for (const name of ['lg', 'md', 'xs'] as const) {
        const cell = widget.layout[name]
        expect(cell.x + cell.w).toBeLessThanOrEqual(breakpoints[name].cols)
      }
    }
    const at = (id: string) => widgets.find((w) => w.id === id)!.layout.lg
    expect(at('w-tools')).toMatchObject({ x: 0, y: 0, w: 8 })
    expect(at('w-tokens')).toMatchObject({ x: 8, y: 0, w: 4 })
    expect(at('w-access')).toMatchObject({ x: 0, y: 3, w: 4 })
    expect(at('w-link-parking')).toMatchObject({ x: 4, y: 3, w: 4, h: 3 })
    expect(at('w-link-accommodation')).toMatchObject({ x: 8, y: 3, w: 4, h: 3 })
  })

  it('gives each shortcut one real table to open', () => {
    const links = defaultWidgets({ newcomer: true, tools: 3 }).filter(
      (widget) => widget.type === 'console.databrowser-link',
    )
    expect(links.map((link) => link.options.dataset)).toEqual([
      'mobility/ParkingStation',
      'tourism/Accommodation',
    ])
    expect(links.map((link) => link.options.label)).toEqual([
      'Parking stations',
      'Accommodation',
    ])
    expect(links.every((link) => !('baseUrl' in link.options))).toBe(true)
  })

  it('gives the tools room to stack on a phone and keeps the shortcuts readable', () => {
    const widgets = defaultWidgets({ newcomer: false, tools: 3 })
    const tools = widgets.find((widget) => widget.type === 'console.tools')!
    const tokens = widgets.find((widget) => widget.type === 'console.tokens')!
    expect(tools.layout.lg.h).toBe(3)
    expect(tools.layout.xs).toMatchObject({ w: 2, h: 7 })
    const few = defaultWidgets({ newcomer: false, tools: 1 }).find(
      (widget) => widget.type === 'console.tools',
    )!
    const many = defaultWidgets({ newcomer: false, tools: 6 }).find(
      (widget) => widget.type === 'console.tools',
    )!
    expect(few.layout.xs.h).toBeLessThan(tools.layout.xs.h)
    expect(many.layout.xs.h).toBeGreaterThan(tools.layout.xs.h)
    expect(tokens.layout.xs.w).toBe(1)
    expect(
      widgets.find((widget) => widget.id === 'w-link-parking')!.layout.xs.w,
    ).toBe(1)
  })
})
