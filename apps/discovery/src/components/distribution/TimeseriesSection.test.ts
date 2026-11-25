import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { appPlugins, fakeCatalog } from '../../../test/support.ts'
import TimeseriesSection from './TimeseriesSection.vue'

function series(count: number, withUrl = true) {
  return Array.from({ length: count }, (_, index) => ({
    name: `series-${index}`,
    unit: 'count',
    type: 'Instantaneous',
    period: 300,
    ...(withUrl
      ? { url: `https://api.example/v2/flat/Station/series-${index}/latest` }
      : {}),
  }))
}

function section(
  items: ReturnType<typeof series>,
  language: 'en' | 'it' | 'de' = 'en',
) {
  const { plugins } = appPlugins(fakeCatalog({}), language)
  return mount(TimeseriesSection, {
    props: { series: items },
    global: { plugins },
  })
}

describe('TimeseriesSection', () => {
  it('lists each series with its name, unit and period under a Timeseries heading', () => {
    const wrapper = section(series(2))
    expect(wrapper.get('h2').text()).toContain('Timeseries')
    expect(wrapper.text()).toContain('series-0')
    expect(wrapper.text()).toContain('5 min')
  })

  it('gives each series with a url a Copy and an Open button on that url', () => {
    const wrapper = section(series(1))
    const open = wrapper.get('a[aria-label="Open series-0"]')
    expect(open.attributes('href')).toBe(
      'https://api.example/v2/flat/Station/series-0/latest',
    )
    expect(
      wrapper.find('button[aria-label="Copy URL of series-0"]').exists(),
    ).toBe(true)
  })

  it('shows no buttons for a series without a url', () => {
    const wrapper = section(series(2, false))
    expect(wrapper.find('a[aria-label^="Open"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label^="Copy"]').exists()).toBe(false)
  })

  it('copies the url the catalog gave, not one it built', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    const wrapper = section(series(1))
    await wrapper
      .get('button[aria-label="Copy URL of series-0"]')
      .trigger('click')
    expect(writeText).toHaveBeenCalledWith(
      'https://api.example/v2/flat/Station/series-0/latest',
    )
  })

  it('shows the first eight of a long list, all on request, and fewer again', async () => {
    const wrapper = section(series(12))
    expect(wrapper.findAll('tbody tr')).toHaveLength(8)
    await wrapper.get('button:not([aria-label])').trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(12)
    expect(wrapper.text()).toContain('Show less')
    await wrapper.get('button:not([aria-label])').trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(8)
    expect(wrapper.text()).toContain('Show all 12')
  })

  it('lists a name measured at two periods once, and counts names', () => {
    const wrapper = section([
      ...series(1),
      { ...series(1)[0]!, period: 60, url: undefined as never },
    ])
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.text()).toContain('1 min, 5 min')
    expect(wrapper.get('h2').text()).toContain('1')
    expect(wrapper.findAll('a[aria-label="Open series-0"]')).toHaveLength(1)
  })

  it('counts names, not observations, in Show all', () => {
    const many = series(12).flatMap((entry) => [
      entry,
      { ...entry, period: 60 },
    ])
    expect(section(many).text()).toContain('Show all 12')
  })

  it('has no Show all for a short list', () => {
    expect(section(series(3)).text()).not.toContain('Show all')
  })

  it('speaks the language of the page', () => {
    expect(section(series(1), 'de').text()).toContain('Zeitreihen')
    expect(section(series(1), 'it').text()).toContain('Serie temporali')
  })
})
