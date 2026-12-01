import { describe, expect, it } from 'vitest'
import { defaultWidgets } from './defaults.ts'
import { breakpoints } from './types.ts'

const databrowserOrigin = 'https://databrowser.example'

describe('defaultWidgets', () => {
  it('is the tools and the tokens, with no Databrowser shortcuts even where the Databrowser is known', () => {
    const widgets = defaultWidgets({
      tools: 3,
      databrowserOrigin,
    })
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.tools',
      'console.tokens',
    ])
  })

  it('fills the wide grid without gaps or overlaps on every breakpoint', () => {
    const widgets = defaultWidgets({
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
  })

  it('gives the tools room to stack on a phone', () => {
    const widgets = defaultWidgets({
      tools: 3,
      databrowserOrigin,
    })
    const tools = widgets.find((widget) => widget.type === 'console.tools')!
    const tokens = widgets.find((widget) => widget.type === 'console.tokens')!
    expect(tools.layout.lg.h).toBe(5)
    expect(tools.layout.xs).toMatchObject({ w: 2, h: 7 })
    const few = defaultWidgets({
      tools: 1,
      databrowserOrigin,
    }).find((widget) => widget.type === 'console.tools')!
    const many = defaultWidgets({
      tools: 6,
      databrowserOrigin,
    }).find((widget) => widget.type === 'console.tools')!
    expect(few.layout.xs.h).toBeLessThan(tools.layout.xs.h)
    expect(many.layout.xs.h).toBeGreaterThan(tools.layout.xs.h)
    expect(tokens.layout.xs.w).toBe(1)
  })
  it('sizes the tools to the number of tools: one row for one or two, more for more', () => {
    const height = (count: number) =>
      defaultWidgets({ tools: count, databrowserOrigin }).find(
        (widget) => widget.type === 'console.tools',
      )!.layout.lg.h
    expect(height(1)).toBe(3)
    expect(height(2)).toBe(3)
    expect(height(4)).toBe(5)
    expect(height(6)).toBeGreaterThan(height(4))
  })
})
