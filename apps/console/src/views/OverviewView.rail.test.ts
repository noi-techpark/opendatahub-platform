import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeIam, mountPage } from '../../test/support.ts'
import { serialize } from '../dashboard/document.ts'
import type { PlacedWidget } from '../dashboard/types.ts'
import OverviewView from './OverviewView.vue'

vi.mock('../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const placed = (
  id: string,
  type: string,
  at: ReturnType<typeof cell>,
): PlacedWidget => ({
  id,
  type,
  options: {},
  layout: { lg: at, md: cell(0, at.y, 6, at.h), xs: cell(0, at.y, 2, at.h) },
})
const two = [
  placed('tok', 'console.tokens', cell(0, 0, 8, 4)),
  placed('txt', 'console.text', cell(8, 0, 4, 2)),
]

/** How wide every element reads as: the page's row, and with it the room the rail has. */
function width(pixels: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(pixels)
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  width(1200)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ items: [], data: [] })),
  )
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

async function view(widgets = two) {
  const iam = fakeIam({
    getData: vi.fn(async () => ({
      data: JSON.parse(JSON.stringify(serialize(widgets, []))),
      version: '"3"',
    })),
  })
  const wrapper = await mountPage(OverviewView, { signedIn: true, iam })
  await flushPromises()
  await flushPromises()
  return { wrapper, iam }
}

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
  ) as HTMLButtonElement | undefined

async function click(name: string) {
  const target = button(name)
  if (!target) throw new Error(`no button ${name}`)
  target.focus()
  target.click()
  await flushPromises()
}

const rail = () => document.querySelector('aside[data-side]')
const bar = () => document.querySelector('[data-testid="add-widget-bar"]')
const escape = async (target: Element) => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  )
  await flushPromises()
}
const widgetIds = () =>
  [...document.querySelectorAll('[data-widget-id]')].map((el) =>
    el.getAttribute('data-widget-id'),
  )

async function inRail(name: string) {
  const target = [...rail()!.querySelectorAll('button')].find(
    (b) =>
      b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
  )!
  target.focus()
  target.click()
  await flushPromises()
}

async function draft(title = 'Tokens') {
  await click('Customise dashboard')
  await click('Add widget')
  await click(`Place ${title} in the dashboard`)
}

describe('where the rail goes', () => {
  it('stands beside the dashboard only where the grid keeps the wide layout next to it', async () => {
    width(1700)
    await view()
    await click('Customise dashboard')
    await click('Add widget')
    expect(rail()!.getAttribute('data-side')).toBe('beside')
  })

  it('lays a side sheet over the right edge where the grid would be squeezed below the wide layout, and moves nothing', async () => {
    width(1200)
    await view()
    await click('Customise dashboard')
    const grid = document.querySelector('[data-breakpoint]')!
    await click('Add widget')
    expect(rail()!.getAttribute('data-side')).toBe('over')
    expect(rail()!.className).toContain('fixed')
    expect(document.querySelector('[data-breakpoint]')).toBe(grid)
  })

  it('rises from the bottom on a phone', async () => {
    const matches = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: !query.includes('min-width'),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
        }) as unknown as MediaQueryList,
    )
    try {
      width(1200)
      await view()
      await click('Customise dashboard')
      await click('Add widget')
      expect(rail()!.getAttribute('data-side')).toBe('sheet')
    } finally {
      matches.mockRestore()
    }
  })

  it.each([1700, 1200])(
    'keeps the widgets and the layout in place when the rail opens and closes at %s px',
    async (pixels) => {
      width(pixels)
      await view()
      await click('Customise dashboard')
      const grid = document.querySelector('[data-breakpoint]')!
      const layout = grid.getAttribute('data-breakpoint')
      const node = document.querySelector('[data-widget-id="tok"]')!
      await click('Add widget')
      await click('Place Text in the dashboard')
      await inRail('Cancel')
      expect(rail() ?? null).toBeNull()
      expect(document.querySelector('[data-widget-id="tok"]')).toBe(node)
      expect(document.querySelector('[data-breakpoint]')).toBe(grid)
      expect(grid.getAttribute('data-breakpoint')).toBe(layout)
    },
  )
})

describe('Escape in the rail', () => {
  it('leaves a layer inside the rail to close itself, and folds the draft only when nothing is open', async () => {
    await view()
    await draft()
    const inside = rail()!.querySelector('h2')!
    const menu = document.createElement('div')
    menu.setAttribute('role', 'listbox')
    const option = document.createElement('button')
    menu.append(option)
    rail()!.append(menu)
    await escape(option)
    expect(bar()).toBeNull()
    const trigger = document.createElement('button')
    trigger.setAttribute('aria-expanded', 'true')
    rail()!.append(trigger)
    await escape(trigger)
    expect(bar()).toBeNull()
    await escape(inside)
    expect(bar()).not.toBeNull()
  })

  it('does nothing for a key pressed outside the rail', async () => {
    await view()
    await draft()
    await escape(document.body)
    await escape(document.querySelector('[role="toolbar"]')!)
    expect(bar()).toBeNull()
    expect(rail()).not.toBeNull()
  })

  it('closes the list of widgets', async () => {
    await view()
    await click('Customise dashboard')
    await click('Add widget')
    await escape(rail()!.querySelector('h2')!)
    expect(rail() ?? null).toBeNull()
  })
})

describe('where focus goes', () => {
  it('goes back to Add widget after Cancel, Close and Escape on the list', async () => {
    await view()
    await draft()
    await inRail('Cancel')
    expect(document.activeElement?.textContent?.trim()).toBe('Add widget')
    await click('Add widget')
    await escape(rail()!.querySelector('h2')!)
    await flushPromises()
    expect(document.activeElement?.textContent?.trim()).toBe('Add widget')
    await click('Add widget')
    await inRail('Close')
    expect(document.activeElement?.textContent?.trim()).toBe('Add widget')
  })

  it('goes to the frame of the widget after Add to dashboard', async () => {
    await view()
    await draft()
    await click('Add to dashboard')
    await flushPromises()
    const added = widgetIds().find((id) => id !== 'tok' && id !== 'txt')!
    expect(
      document
        .querySelector(`[data-widget-id="${added}"]`)!
        .contains(document.activeElement),
    ).toBe(true)
  })
})

describe('Undo while a draft is open', () => {
  it('is off in the toolbar and on Ctrl+Z, which would leave the form behind', async () => {
    await view()
    await click('Customise dashboard')
    await click('Remove Text')
    expect(button('Undo')!.disabled).toBe(false)
    await click('Add widget')
    await click('Place Tokens in the dashboard')
    expect(button('Undo')!.disabled).toBe(true)
    const before = widgetIds()
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    )
    await flushPromises()
    expect(widgetIds()).toEqual(before)
    expect(rail()).not.toBeNull()
  })
})

describe('the toolbar while a draft is open', () => {
  it('keeps the draft when Add widget is chosen again, and brings the folded panel back', async () => {
    await view()
    await draft()
    await escape(rail()!.querySelector('h2')!)
    expect(bar()).not.toBeNull()
    await click('Add widget')
    expect(bar()).toBeNull()
    expect(rail()!.querySelector('h2')!.textContent).toContain('Tokens')
    expect(widgetIds()).toHaveLength(3)
  })
})

describe('what is said and shown after adding', () => {
  it('says each addition in the live region, even the same words twice, and shows no toast over the open panel', async () => {
    await view()
    await draft()
    await click('Add to dashboard')
    const region = () =>
      document.querySelector('[data-testid="rail-announcement"]')!.textContent
    expect(region()).toContain('Tokens added')
    expect(document.querySelector('[data-testid="undo-toast"]')).not.toBeNull()
    await click('Add widget')
    expect(document.querySelector('[data-testid="undo-toast"]')).toBeNull()
    await click('Place Tokens in the dashboard')
    await click('Add to dashboard')
    expect(region()).toContain('Tokens added')
  })

  it('holds the toast while it is hovered or has focus', async () => {
    vi.useFakeTimers()
    try {
      await view()
      await draft()
      await click('Add to dashboard')
      const toast = document.querySelector('[data-testid="undo-toast"]')!
      toast.dispatchEvent(new MouseEvent('mouseenter'))
      vi.advanceTimersByTime(20_000)
      await flushPromises()
      expect(
        document.querySelector('[data-testid="undo-toast"]'),
      ).not.toBeNull()
      toast.dispatchEvent(new MouseEvent('mouseleave'))
      vi.advanceTimersByTime(9_000)
      await flushPromises()
      expect(document.querySelector('[data-testid="undo-toast"]')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the customising the person began when the added widget is undone', async () => {
    await view()
    await click('Customise dashboard')
    await click('Add widget')
    await click('Place Tokens in the dashboard')
    await click('Add to dashboard')
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull()
    await click('Undo')
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull()
  })
})

describe('the Configure panel', () => {
  it('holds the options a widget needs and keeps the others behind Advanced, closed', async () => {
    await view([
      {
        ...placed('l', 'console.link', cell(0, 0, 4, 3)),
        options: { title: 'Stays', url: 'https://x.test' },
      },
    ])
    await click('Customise dashboard')
    await click('Configure Stays')
    const panel = document.querySelector('[role="dialog"]')!
    expect(panel.querySelector('input[maxlength="60"]')).not.toBeNull()
    const more = panel.querySelector('[data-testid="configure-advanced"]')!
    expect(
      more
        .querySelector('button[aria-expanded]')!
        .getAttribute('aria-expanded'),
    ).toBe('false')
    expect(more.textContent).toContain('Description')
    expect(more.textContent).toContain('Button label')
  })
})
