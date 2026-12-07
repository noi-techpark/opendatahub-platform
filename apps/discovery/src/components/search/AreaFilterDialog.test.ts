import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import AreaFilterDialog from './AreaFilterDialog.vue'

const square = 'POLYGON ((11 46, 12 46, 12 47, 11 47, 11 46))'

vi.mock('./area-loader.ts', () => ({
  loadAreaMap: () => import('../../../test/area-map-stub.ts'),
}))

afterEach(() => {
  document.body.innerHTML = ''
})

async function dialog(shape?: string) {
  const { plugins } = appPlugins(fakeCatalog({}))
  const wrapper = mount(AreaFilterDialog, {
    props: { shape, open: false },
    global: { plugins },
    attachTo: document.body,
  })
  await wrapper.setProps({ open: true })
  await vi.waitFor(() =>
    expect(body().querySelector('[data-test="held"]')).not.toBeNull(),
  )
  await flushPromises()
  return wrapper
}

const body = () => document.body

function press(label: string) {
  const button = [...body().querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === label,
  )
  button?.click()
}

describe('AreaFilterDialog', () => {
  it('hands the map the WKT area the search holds', async () => {
    await dialog(square)
    expect(body().querySelector('[data-test="held"]')?.textContent).toBe(square)
  })

  it('hands the map its announcements with the placeholders unfilled', async () => {
    await dialog()
    expect(body().querySelector('[data-test="announce"]')?.textContent).toBe(
      'Polygon set, {count} vertices, simplified from {from}',
    )
  })

  it('applies the WKT the map made and says when it simplified the area', async () => {
    const wrapper = await dialog()
    ;(body().querySelector('[data-test="draw"]') as HTMLElement).click()
    await flushPromises()
    expect(body().textContent).toContain(
      'The area was simplified from 400 to 90 points to fit the search.',
    )
    press('Show collections in this area')
    await flushPromises()
    expect(wrapper.emitted('apply')).toEqual([
      ['POLYGON ((1 2, 3 2, 3 4, 1 2))'],
    ])
  })

  it('applies no area after the area is cleared', async () => {
    const wrapper = await dialog(square)
    press('Clear area')
    await flushPromises()
    press('Show collections in this area')
    await flushPromises()
    expect(wrapper.emitted('apply')).toEqual([[undefined]])
  })
})
