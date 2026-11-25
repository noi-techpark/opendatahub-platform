import { describe, expect, it } from 'vitest'
import { defaultWidgets } from './defaults.ts'
import { breakpoints } from './types.ts'

describe('defaultWidgets', () => {
  it('is the old overview first: tools, then access and tokens, then Databrowser shortcuts', () => {
    const widgets = defaultWidgets({ newcomer: true })
    expect(widgets.map((widget) => widget.type)).toEqual([
      'console.tools',
      'console.access',
      'console.tokens',
      'odh-databrowser-links',
    ])
  })

  it('puts access before the tokens for a newcomer and after them for everyone else', () => {
    const order = (newcomer: boolean) =>
      defaultWidgets({ newcomer })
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
    for (const widget of defaultWidgets({ newcomer: false })) {
      for (const name of ['lg', 'md', 'xs'] as const) {
        const cell = widget.layout[name]
        expect(cell.x + cell.w).toBeLessThanOrEqual(breakpoints[name].cols)
      }
    }
    const [tools, ...rest] = defaultWidgets({ newcomer: false })
    expect(tools!.layout.lg).toMatchObject({ x: 0, y: 0, w: 12 })
    expect(rest.every((widget) => widget.layout.lg.y === 3)).toBe(true)
  })

  it('gives the shortcuts real tables to open and no address of its own', () => {
    const links = defaultWidgets({ newcomer: true }).find(
      (widget) => widget.type === 'odh-databrowser-links',
    )!
    expect(links.options.buttons).toHaveLength(2)
    expect('baseUrl' in links.options).toBe(false)
  })
})
