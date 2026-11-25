import { describe, expect, it } from 'vitest'
import { defaultWidgets } from './defaults.ts'
import { breakpoints } from './types.ts'

const databrowserOrigin = 'https://databrowser.example'

describe('defaultWidgets', () => {
  it('is the old overview first: tools, then access and tokens, then Databrowser shortcuts', () => {
    const widgets = defaultWidgets({
      newcomer: true,
      tools: 3,
      databrowserOrigin,
    })
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.tools',
      'console.access',
      'console.tokens',
      'console.link',
      'console.link',
    ])
  })

  it('puts access before the tokens for a newcomer and after them for everyone else', () => {
    const order = (newcomer: boolean) =>
      defaultWidgets({ newcomer, tools: 3, databrowserOrigin })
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
    const widgets = defaultWidgets({
      newcomer: false,
      tools: 3,
      databrowserOrigin,
    })
    for (const widget of widgets) {
      for (const name of ['lg', 'md', 'xs'] as const) {
        const cell = widget.layout[name]
        expect(cell.x + cell.w).toBeLessThanOrEqual(breakpoints[name].cols)
      }
    }
    const at = (id: string) => widgets.find((w) => w.id === id)!.layout.lg
    // Three tools are two rows of cards, so the tools are five rows high, and so is the tile beside them.
    expect(at('w-tools')).toMatchObject({ x: 0, y: 0, w: 8, h: 5 })
    expect(at('w-tokens')).toMatchObject({ x: 8, y: 0, w: 4, h: 5 })
    expect(at('w-access')).toMatchObject({ x: 0, y: 5, w: 4 })
    expect(at('w-link-parking')).toMatchObject({ x: 4, y: 5, w: 4, h: 3 })
    expect(at('w-link-accommodation')).toMatchObject({ x: 8, y: 5, w: 4, h: 3 })
  })

  it('gives each shortcut one real table to open', () => {
    const links = defaultWidgets({
      newcomer: true,
      tools: 3,
      databrowserOrigin,
    }).filter((widget) => widget.type === 'console.link')
    expect(links.map((link) => link.options.url)).toEqual([
      'https://databrowser.example/dataset/table/mobility/ParkingStation',
      'https://databrowser.example/dataset/table/tourism/Accommodation',
    ])
    expect(links.map((link) => link.options.title)).toEqual([
      'Parking stations',
      'Accommodation',
    ])
  })

  it('leaves the shortcuts out where the environment does not say where the Databrowser is', () => {
    const widgets = defaultWidgets({ newcomer: true, tools: 3 })
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.tools',
      'console.access',
      'console.tokens',
    ])
  })

  it('gives the tools room to stack on a phone and keeps the shortcuts readable', () => {
    const widgets = defaultWidgets({
      newcomer: false,
      tools: 3,
      databrowserOrigin,
    })
    const tools = widgets.find((widget) => widget.type === 'console.tools')!
    const tokens = widgets.find((widget) => widget.type === 'console.tokens')!
    expect(tools.layout.lg.h).toBe(5)
    expect(tools.layout.xs).toMatchObject({ w: 2, h: 7 })
    const few = defaultWidgets({
      newcomer: false,
      tools: 1,
      databrowserOrigin,
    }).find((widget) => widget.type === 'console.tools')!
    const many = defaultWidgets({
      newcomer: false,
      tools: 6,
      databrowserOrigin,
    }).find((widget) => widget.type === 'console.tools')!
    expect(few.layout.xs.h).toBeLessThan(tools.layout.xs.h)
    expect(many.layout.xs.h).toBeGreaterThan(tools.layout.xs.h)
    expect(tokens.layout.xs.w).toBe(1)
    expect(
      widgets.find((widget) => widget.id === 'w-link-parking')!.layout.xs.w,
    ).toBe(1)
  })
  it('sizes the tools to the number of tools: one row for one or two, more for more', () => {
    const height = (count: number) =>
      defaultWidgets({ newcomer: false, tools: count, databrowserOrigin }).find(
        (widget) => widget.type === 'console.tools',
      )!.layout.lg.h
    expect(height(1)).toBe(3)
    expect(height(2)).toBe(3)
    expect(height(4)).toBe(5)
    expect(height(6)).toBeGreaterThan(height(4))
  })
})
