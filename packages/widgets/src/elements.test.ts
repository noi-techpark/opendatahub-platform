// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

class FakeResizeObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: { width: 600, height: 300 },
        } as ResizeObserverEntry,
      ],
      this as never,
    )
  }
  disconnect() {}
  unobserve() {}
}

beforeAll(async () => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  await import('./vue/timeseries-chart.ts')
})

afterEach(() => {
  document.body.replaceChildren()
})

const json = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const flush = () => new Promise((resolve) => setTimeout(resolve, 20))

const sub = (el: Element) =>
  el.shadowRoot!.querySelector('header span')?.textContent ?? ''
const lines = (el: Element) =>
  el.shadowRoot!.querySelectorAll('[data-testid=series-chart-line]')

type Chart = HTMLElement & {
  fetcher: (input: string) => Promise<Response>
  config: unknown
}

/** A value `hoursAgo` hours back, so that it lies in the last period whatever day the test runs. */
const measurement = (
  scode: string,
  sname: string,
  hoursAgo: number,
  value: number,
) => ({
  scode,
  sname,
  mvalue: value,
  mvalidtime: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  mperiod: 600,
  tunit: '',
})

describe('odh-timeseries-chart', () => {
  it('asks the timeseries API and draws a line per station with a legend', async () => {
    const calls: string[] = []
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = (input) => {
      calls.push(input)
      return json({
        data: [
          measurement('a', 'Station A', 3, 3),
          measurement('a', 'Station A', 2, 5),
        ],
      })
    }
    el.setAttribute('stations', 'a')
    el.setAttribute('period', '24h')
    document.body.append(el)
    await flush()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('/v2/flat/ParkingStation/free/')
    expect(calls[0]).toContain('where=scode.in.(%22a%22)')
    expect(lines(el)).toHaveLength(1)
    expect(el.shadowRoot!.textContent).toContain('Station A')
    expect(
      el.shadowRoot!.querySelector('[role=slider]')?.getAttribute('aria-label'),
    ).toBe('Time cursor')
  })

  it('draws the series of a pin, one request for each measurement, over the window it names', async () => {
    const from = new Date(Date.now() - 8 * 3_600_000)
    const to = new Date(Date.now() - 1 * 3_600_000)
    const calls: string[] = []
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = (input) => {
      calls.push(input)
      return json({
        data: input.includes('/free/')
          ? [measurement('p1', 'P1', 5, 3), measurement('p1', 'P1', 4, 5)]
          : [measurement('m1', 'M1', 5, 12), measurement('m1', 'M1', 4, 14)],
      })
    }
    el.config = {
      from: from.toISOString(),
      to: to.toISOString(),
      series: [
        { stationType: 'ParkingStation', station: 'p1', dataType: 'free' },
        {
          stationType: 'MeteoStation',
          station: 'm1',
          dataType: 'air-temperature',
        },
      ],
    }
    document.body.append(el)
    await flush()
    expect(calls).toHaveLength(2)
    expect(calls[0]).toContain(
      `/v2/flat/ParkingStation/free/${encodeURIComponent(from.toISOString())}/${encodeURIComponent(to.toISOString())}`,
    )
    expect(calls[1]).toContain('/v2/flat/MeteoStation/air-temperature/')
    expect(lines(el)).toHaveLength(2)
    expect(sub(el)).toContain('free, air-temperature')
  })

  it('asks again from a fetcher set after the first request', async () => {
    const first = vi.fn(() => json({ data: [] }))
    const second = vi.fn(() => json({ data: [measurement('a', 'A', 2, 1)] }))
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = first
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    el.fetcher = second
    await flush()
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
    expect(lines(el)).toHaveLength(1)
  })

  it('asks for stations before it fetches anything', async () => {
    const fetcher = vi.fn()
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = fetcher
    document.body.append(el)
    await flush()
    expect(fetcher).not.toHaveBeenCalled()
    expect(el.shadowRoot!.textContent).toContain('Choose at least one station')
  })

  it('shows an error with a retry when the API fails', async () => {
    let fail = true
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () =>
      fail
        ? Promise.resolve(new Response('', { status: 500 }))
        : json({ data: [measurement('a', 'A', 2, 1)] })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    expect(el.shadowRoot!.querySelector('[role=alert]')?.textContent).toContain(
      'could not be loaded',
    )
    fail = false
    el.shadowRoot!.querySelector<HTMLButtonElement>(
      '[role=alert] + button',
    )!.click()
    await flush()
    expect(lines(el)).toHaveLength(1)
  })

  it('has the values as a table for a screen reader', async () => {
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () => json({ data: [measurement('a', 'A', 2, 7)] })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    expect(el.shadowRoot!.querySelector('table')?.textContent).toContain('7')
  })

  it('says that a period has no values, and not that something broke', async () => {
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () => json({ data: [] })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    expect(el.shadowRoot!.querySelector('[role=alert]')).toBeNull()
    expect(el.shadowRoot!.textContent).toContain('No values')
  })
})

describe('the lang attribute', () => {
  it('shows the chart in the language of the element and starts it over when the language changes', async () => {
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () =>
      json({ data: [measurement('a', 'Station A', 2, 1234.5)] })
    el.config = { stations: ['a'], period: '24h' }
    el.setAttribute('lang', 'it')
    document.body.append(el)
    await flush()
    expect(sub(el)).toContain('ultime 24 ore')
    expect(
      el.shadowRoot!.querySelector('[role=slider]')?.getAttribute('aria-label'),
    ).toBe('Cursore del tempo')
    el.setAttribute('lang', 'de')
    await flush()
    expect(sub(el)).toContain('letzte 24 Stunden')
    expect(
      el.shadowRoot!.querySelector('[role=slider]')?.getAttribute('aria-label'),
    ).toBe('Zeitcursor')
  })

  it('shows the error state of the chart for an HTML or JSON refusal, in the language', async () => {
    for (const body of [
      '<html>400</html>',
      JSON.stringify({
        message: 'You have exceeded the date range limit of 5 days',
      }),
    ]) {
      const el = document.createElement('odh-timeseries-chart') as Chart
      el.fetcher = () => Promise.resolve(new Response(body, { status: 400 }))
      el.config = { stations: ['a'] }
      el.setAttribute('lang', 'de')
      document.body.append(el)
      await flush()
      expect(
        el.shadowRoot!.querySelector('[role=alert]')?.textContent,
      ).toContain('Die Werte konnten nicht geladen werden.')
      expect(
        el.shadowRoot!.querySelector('[role=alert] + button')?.textContent,
      ).toBe('Erneut versuchen')
      el.remove()
    }
  })

  it('does not fetch again for an unchanged option update', async () => {
    const fetcher = vi.fn(() => json({ data: [] }))
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = fetcher
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    el.config = { stations: ['a'], title: 'Only the title changed' }
    await flush()
    expect(fetcher).toHaveBeenCalledOnce()
    expect(el.shadowRoot!.querySelector('h2')?.textContent).toBe(
      'Only the title changed',
    )
  })
})

describe('the styles of the element', () => {
  it('keeps a sheet another part of the element adopted when the element starts over', async () => {
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () => json({ data: [] })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    const root = el.shadowRoot!
    const other = new CSSStyleSheet()
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, other]
    el.setAttribute('lang', 'de')
    await flush()
    expect(root.adoptedStyleSheets).toContain(other)
    expect(root.adoptedStyleSheets).toHaveLength(3)
  })
})
