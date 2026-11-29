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
  await import('./timeseries-chart/index.ts')
})

afterEach(() => {
  document.body.replaceChildren()
})

const json = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const flush = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('odh-timeseries-chart', () => {
  type Chart = HTMLElement & {
    fetcher: (input: string) => Promise<Response>
    config: unknown
  }

  it('asks the timeseries API and draws a line per station with a legend', async () => {
    const calls: string[] = []
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = (input) => {
      calls.push(input)
      return json({
        data: [
          {
            scode: 'a',
            sname: 'Station A',
            mvalue: 3,
            mvalidtime: '2026-03-02T10:00:00Z',
          },
          {
            scode: 'a',
            sname: 'Station A',
            mvalue: 5,
            mvalidtime: '2026-03-02T11:00:00Z',
          },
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
    expect(el.shadowRoot!.querySelectorAll('svg path')).toHaveLength(1)
    expect(el.shadowRoot!.querySelector('.legend')?.textContent).toContain(
      'Station A',
    )
    expect(
      el.shadowRoot!.querySelector('svg')?.getAttribute('aria-label'),
    ).toContain('Station A')
  })

  it('asks again from a fetcher set after the first request', async () => {
    const first = vi.fn(() => json({ data: [] }))
    const second = vi.fn(() =>
      json({
        data: [
          {
            scode: 'a',
            sname: 'A',
            mvalue: 1,
            mvalidtime: '2026-03-02T10:00:00Z',
          },
        ],
      }),
    )
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = first
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    el.fetcher = second
    await flush()
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
    expect(el.shadowRoot!.querySelector('svg')).not.toBeNull()
  })

  it('asks for stations before it fetches anything', async () => {
    const fetcher = vi.fn()
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = fetcher
    document.body.append(el)
    await flush()
    expect(fetcher).not.toHaveBeenCalled()
    expect(el.shadowRoot!.querySelector('.status')?.textContent).toContain(
      'Choose at least one station',
    )
  })

  it('shows an error with a retry when the API fails', async () => {
    let fail = true
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () =>
      fail
        ? Promise.resolve(new Response('', { status: 500 }))
        : json({
            data: [
              { scode: 'a', mvalue: 1, mvalidtime: '2026-03-02T10:00:00Z' },
            ],
          })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    expect(el.shadowRoot!.querySelector('[role=alert]')?.textContent).toContain(
      'could not be loaded',
    )
    fail = false
    el.shadowRoot!.querySelector<HTMLButtonElement>('.status button')!.click()
    await flush()
    expect(el.shadowRoot!.querySelector('svg')).not.toBeNull()
  })

  it('offers the values as a table', async () => {
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = () =>
      json({
        data: [
          {
            scode: 'a',
            sname: 'A',
            mvalue: 7,
            mvalidtime: '2026-03-02T10:00:00Z',
          },
        ],
      })
    el.config = { stations: ['a'] }
    document.body.append(el)
    await flush()
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.link')!.click()
    expect(
      el.shadowRoot!.querySelector('table td:last-child')?.textContent,
    ).toBe('7')
  })
})

describe('the lang attribute', () => {
  type Chart = HTMLElement & {
    fetcher: (input: string) => Promise<Response>
    config: unknown
  }

  it('shows the chart in the language of the element and starts it over when the language changes', async () => {
    const calls = vi.fn(() =>
      json({
        data: [
          {
            scode: 'a',
            sname: 'Station A',
            mvalue: 1234.5,
            mvalidtime: '2026-03-02 10:00:00.000+0000',
          },
        ],
      }),
    )
    const el = document.createElement('odh-timeseries-chart') as Chart
    el.fetcher = calls
    el.config = { stations: ['a'], period: '24h' }
    el.setAttribute('lang', 'it')
    document.body.append(el)
    await flush()
    expect(el.shadowRoot!.querySelector('.sub')?.textContent).toContain(
      'ultime 24 ore',
    )
    expect(el.shadowRoot!.querySelector('button.link')?.textContent).toBe(
      'Mostra come tabella',
    )
    el.setAttribute('lang', 'de')
    await flush()
    expect(el.shadowRoot!.querySelector('.sub')?.textContent).toContain(
      'letzte 24 Stunden',
    )
    expect(el.shadowRoot!.querySelector('button.link')?.textContent).toBe(
      'Als Tabelle anzeigen',
    )
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.link')!.click()
    expect(
      el.shadowRoot!.querySelector('table td:last-child')?.textContent,
    ).toBe('1.234,5')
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
      expect(el.shadowRoot!.querySelector('.status button')?.textContent).toBe(
        'Erneut versuchen',
      )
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
  })
})
