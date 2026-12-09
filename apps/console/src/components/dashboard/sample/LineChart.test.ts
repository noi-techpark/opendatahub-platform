import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LineChart from './LineChart.vue'

const days = [0, 1, 2, 3].map((day) => Date.UTC(2026, 11, 5 + day))

function chart() {
  return mount(LineChart, {
    props: {
      days,
      series: [
        { name: 'Website', values: [1000, 2000, 3000, 4000] },
        { name: 'Nightly import', values: [500, 500, 500, 500] },
        { name: 'Personal', values: [0, 100, 0, 200] },
      ],
      lang: 'en',
      label: 'Requests per day',
      totalLabel: 'Total',
      axisValue: (value: number) => `${value} k`,
      readoutValue: (value: number) => String(value),
    },
  })
}

const pointer = async (
  wrapper: ReturnType<typeof chart>,
  type: string,
  clientX: number,
) => {
  wrapper
    .get('[data-testid="chart-plot"]')
    .element.dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }))
  await wrapper.vm.$nextTick()
}

afterEach(() => vi.restoreAllMocks())

describe('LineChart', () => {
  it('names every line in the legend and draws one path for each', () => {
    const wrapper = chart()
    const legend = wrapper.get('ul').text()
    expect(legend).toContain('Website')
    expect(legend).toContain('Nightly import')
    expect(legend).toContain('Personal')
    expect(wrapper.findAll('[data-testid="chart-plot"] path')).toHaveLength(3)
  })

  it('tells the lines apart without their colour: each is dashed differently', () => {
    const dashes = chart()
      .findAll('[data-testid="chart-plot"] path')
      .map((path) => path.attributes('stroke-dasharray'))
    expect(new Set(dashes).size).toBe(3)
  })

  it('holds every value in a table for a screen reader, named like the chart', () => {
    const table = chart().get('table')
    expect(table.get('caption').text()).toBe('Requests per day')
    const heads = table.findAll('thead th').map((cell) => cell.text())
    expect(heads).toEqual(['Website', 'Nightly import', 'Personal', 'Total'])
    expect(table.findAll('tbody tr')).toHaveLength(4)
    expect(
      table
        .findAll('tbody tr')[3]!
        .findAll('td')
        .map((cell) => cell.text()),
    ).toEqual(['4000', '500', '200', '4700'])
  })

  it('shows nothing until a day is hovered, then the values of the day and their total', async () => {
    const wrapper = chart()
    expect(wrapper.find('[data-testid="chart-readout"]').exists()).toBe(false)
    await pointer(wrapper, 'pointermove', 1000)
    const readout = wrapper.get('[data-testid="chart-readout"]').text()
    expect(readout).toContain('Website')
    expect(readout).toContain('4000')
    expect(readout).toContain('Nightly import')
    expect(readout).toContain('Personal')
    expect(readout).toContain('Total')
    expect(readout).toContain('4700')
  })

  it('shows a day on a touch, and clears it when the pointer leaves', async () => {
    const wrapper = chart()
    await pointer(wrapper, 'pointerdown', 1000)
    expect(wrapper.find('[data-testid="chart-readout"]').exists()).toBe(true)
    await pointer(wrapper, 'pointerleave', 0)
    expect(wrapper.find('[data-testid="chart-readout"]').exists()).toBe(false)
  })

  it('keeps the readout inside a narrow chart, at either end', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(220)
    const wrapper = chart()
    for (const clientX of [0, 1000]) {
      await pointer(wrapper, 'pointermove', clientX)
      const left = parseFloat(
        wrapper.get<HTMLElement>('[data-testid="chart-readout"]').element.style
          .left,
      )
      expect(left).toBeGreaterThanOrEqual(0)
      expect(left + 190).toBeLessThanOrEqual(220)
    }
  })

  it('is read with the arrow keys and left with Escape', async () => {
    const wrapper = chart()
    const plot = wrapper.get('[role="group"]')
    await plot.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.get('[data-testid="chart-readout"]').text()).toContain(
      '1000',
    )
    await plot.trigger('keydown', { key: 'End' })
    expect(wrapper.get('[data-testid="chart-readout"]').text()).toContain(
      '4700',
    )
    await plot.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[data-testid="chart-readout"]').exists()).toBe(false)
  })

  it('leaves Escape to whatever else listens while no readout is open', async () => {
    const wrapper = chart()
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    })
    wrapper.get('[role="group"]').element.dispatchEvent(escape)
    expect(escape.defaultPrevented).toBe(false)
  })
})
