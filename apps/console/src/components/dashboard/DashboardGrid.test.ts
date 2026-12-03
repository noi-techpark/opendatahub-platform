import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins } from '../../../test/support.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import DashboardGrid from './DashboardGrid.vue'

const cell = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
const widgets: PlacedWidget[] = [
  {
    id: 'tok',
    type: 'console.tokens',
    options: {},
    layout: {
      lg: cell(0, 0, 8, 4),
      md: cell(0, 0, 6, 4),
      xs: cell(0, 0, 2, 4),
    },
  },
]

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function grid(width: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  const wrapper = mount(DashboardGrid, {
    props: { widgets, editing: true },
    global: { plugins: appPlugins({ signedIn: true }) },
  })
  await flushPromises()
  return wrapper
}

describe('DashboardGrid', () => {
  it('reads its layout from its own width: a wide grid is the wide layout, a narrow one the tablet layout', async () => {
    const wide = await grid(1000)
    expect(wide.get('[data-breakpoint]').attributes('data-breakpoint')).toBe(
      'lg',
    )
    const narrow = await grid(700)
    expect(narrow.get('[data-breakpoint]').attributes('data-breakpoint')).toBe(
      'md',
    )
  })

  it('marks a store widget Risky in its header while customising, and only then', async () => {
    const store: PlacedWidget = {
      ...widgets[0]!,
      id: 's',
      type: 'store',
      store: {
        id: 'x',
        version: '1',
        tag: 'x-widget',
        integrity: [],
        title: 'Carsharing',
      },
    }
    const editing = await grid(1200)
    await editing.setProps({ widgets: [...widgets, store], editing: true })
    expect(editing.find('[data-widget-id="s"] [data-risky]').exists()).toBe(
      true,
    )
    expect(editing.find('[data-widget-id="tok"] [data-risky]').exists()).toBe(
      false,
    )
    await editing.setProps({ editing: false })
    expect(editing.find('[data-widget-id="s"] [data-risky]').exists()).toBe(
      false,
    )
  })
})
