import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { emptySearch, type SearchState } from '@opendatahub/catalog-ui'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import FilterSidebar from './FilterSidebar.vue'

const facets = {
  category: [{ value: 'mobility', count: 6 }],
  standard: [{ value: 'gtfs', count: 2 }],
  nature: [],
  lifecycle: [{ value: 'supported', count: 37 }],
  access: [
    { value: 'open', count: 34 },
    { value: 'partly', count: 1 },
    { value: 'closed', count: 2 },
  ],
  license: [{ value: 'CC0-1.0', count: 35 }],
}

function sidebar(change: Partial<SearchState> = {}, loaded = true) {
  const { plugins } = appPlugins(fakeCatalog({}))
  return mount(FilterSidebar, {
    props: {
      state: { ...emptySearch(), ...change },
      facets: loaded ? (facets as never) : undefined,
    },
    global: { plugins },
  })
}

const labelOf = (wrapper: ReturnType<typeof sidebar>, text: string) =>
  wrapper.findAll('label').find((label) => label.text().startsWith(text))!

describe('FilterSidebar', () => {
  it('lists every category, format, data type and lifecycle, with the counts of the facets', () => {
    const wrapper = sidebar()
    expect(labelOf(wrapper, 'Mobility').text()).toContain('6')
    expect(labelOf(wrapper, 'Tourism').text()).toContain('0')
    expect(labelOf(wrapper, 'GTFS').text()).toContain('2')
    expect(labelOf(wrapper, 'Archive')).toBeDefined()
    expect(labelOf(wrapper, 'Supported').text()).toContain('37')
    expect(wrapper.text()).toContain('Open (34)')
    expect(wrapper.text()).toContain('Partly on request (1)')
    expect(wrapper.text()).toContain('On request (2)')
  })

  it('shows no count before the search has answered, so a zero is not a claim', () => {
    const wrapper = sidebar({}, false)
    expect(labelOf(wrapper, 'Mobility').text()).toBe('Mobility')
    expect(wrapper.text()).not.toMatch(/\(\d+\)/)
    expect(wrapper.text()).not.toContain('0')
  })

  it('checks what the URL selects and reports a change with the key and the new state', async () => {
    const wrapper = sidebar({
      facets: { ...emptySearch().facets, category: ['mobility'] },
    })
    const inputs = wrapper.findAll('input[type="checkbox"]')
    expect((inputs[0]!.element as HTMLInputElement).checked).toBe(true)
    await inputs[1]!.setValue(true)
    expect(wrapper.emitted('toggle')).toEqual([['category', 'tourism', true]])
  })

  it('offers the licences of the facets, with a selected one that the facets no longer list', () => {
    const wrapper = sidebar({
      facets: { ...emptySearch().facets, license: ['ODbL-1.0'] },
    })
    const chips = wrapper.findAll('button[aria-pressed]').map((b) => b.text())
    expect(chips).toEqual(expect.arrayContaining(['CC0-1.0', 'ODbL-1.0']))
  })

  it('reports a time coverage once both years are valid and in order', async () => {
    const wrapper = sidebar()
    const [from, to] = wrapper.findAll('input[maxlength="10"]')
    await from!.setValue('2015')
    await to!.setValue('2020')
    expect(wrapper.emitted('coverage')).toEqual([
      ['2015', ''],
      ['2015', '2020'],
    ])
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('refuses a first year after the last, with a message at the fields', async () => {
    const wrapper = sidebar()
    const [from, to] = wrapper.findAll('input[maxlength="10"]')
    await from!.setValue('2022')
    await to!.setValue('2019')
    expect(wrapper.emitted('coverage')).toEqual([['2022', '']])
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'The first date must not be after the last.',
    )
    expect(from!.attributes('aria-invalid')).toBe('true')
    await to!.setValue('2023')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.emitted('coverage')).toEqual([
      ['2022', ''],
      ['2022', '2023'],
    ])
  })

  it('keeps a date of the link that has a month, and checks the order on the whole period', async () => {
    const wrapper = sidebar({ from: '2019', to: '2021-06' })
    const [from, to] = wrapper.findAll('input[maxlength="10"]')
    expect((to!.element as HTMLInputElement).value).toBe('2021-06')
    await from!.setValue('2018')
    expect(wrapper.emitted('coverage')).toEqual([['2018', '2021-06']])
    await from!.setValue('2021-06-15')
    expect(wrapper.emitted('coverage')).toHaveLength(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await from!.setValue('2021-07')
    expect(wrapper.emitted('coverage')).toHaveLength(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('says so for a date that does not exist, and sends nothing', async () => {
    const wrapper = sidebar()
    const [from] = wrapper.findAll('input[maxlength="10"]')
    await from!.setValue('2021-02-30')
    expect(wrapper.emitted('coverage')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('a date')
    expect(from!.attributes('aria-invalid')).toBe('true')
    await from!.setValue('2021-02-28')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.emitted('coverage')).toEqual([['2021-02-28', '']])
  })

  it('switches the geospatial filter and opens the area dialog', async () => {
    const wrapper = sidebar()
    const yes = wrapper.findAll('button').find((b) => b.text() === 'Yes')!
    await yes.trigger('click')
    expect(wrapper.emitted('geospatial')).toEqual([[true]])
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter by area')!
      .trigger('click')
    expect(wrapper.emitted('area')).toHaveLength(1)
  })
})
