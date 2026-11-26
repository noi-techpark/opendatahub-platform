import type { VueWrapper } from '@vue/test-utils'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { orchestratorExamples } from '../../../test/mocks/contract-examples.ts'
import { numberedResponse } from '../../../test/mocks/paging.ts'
import { server } from '../../../test/mocks/server.ts'
import { pagerButton, pagerSummary } from '../../../test/queries.ts'
import { mountApp, settle } from '../../../test/support.ts'

let cleanup: (() => void) | undefined
const requests: {
  method: string
  url: string
  search: string
  body?: unknown
}[] = []

beforeEach(() => {
  requests.length = 0
  server.events.on('request:start', async ({ request }) => {
    requests.push({
      method: request.method,
      url: new URL(request.url).pathname,
      search: new URL(request.url).search,
      body:
        request.method === 'POST'
          ? await request
              .clone()
              .json()
              .catch(() => undefined)
          : undefined,
    })
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
})

async function open(path: string, roles?: string[]) {
  const mounted = await mountApp(path, { roles })
  cleanup = mounted.cleanup
  await settle(8)
  return mounted
}

function button(wrapper: VueWrapper, text: string) {
  const found = wrapper
    .findAll('button')
    .find((item) => item.text().includes(text))
  if (!found) throw new Error(`No button ${text}`)
  return found
}

describe('timeseries index', () => {
  it('shows the index status, its series count and the run history', async () => {
    const { wrapper } = await open('/catalog/timeseries')
    expect(wrapper.find('h1').text()).toContain('Timeseries index')
    const status = wrapper
      .findAll('section')
      .find((item) => item.find('h2').text() === 'Status')!
    expect(status.text()).toContain('20 Nov 2026')
    expect(status.text()).toContain('7c2e4a1b9d0f…')
    expect(status.text()).not.toContain('sha256:')
    expect(status.text()).toContain('0193a4c2-7d1e-7b3a-9c41-00000000238d')
    expect(
      status
        .findAll('button')
        .some((item) => item.text() === 'Copy input hash'),
    ).toBe(true)
    const series = status
      .findAll('dt')
      .find((term) => term.text() === 'Series')!
    expect(series.element.nextElementSibling!.textContent!.trim()).toMatch(
      /^[1-9][\d,.]*$/,
    )
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Succeeded')
    expect(rows[1]!.text()).toContain('catalog answered 503')
  })

  it('says the index is not built yet when the catalog answers 404', async () => {
    server.use(
      http.get('*/v1/admin/timeseries', () =>
        HttpResponse.json(
          { title: 'Not found', status: 404, detail: 'not built' },
          { status: 404 },
        ),
      ),
    )
    const { wrapper } = await open('/catalog/timeseries')
    const status = wrapper
      .findAll('section')
      .find((item) => item.find('h2').text() === 'Status')!
    expect(status.text()).toContain('Not built yet')
    expect(status.text()).not.toContain('Input hash')
  })

  it('rebuilds now, lists the new run and reports a rebuild already running', async () => {
    const { wrapper } = await open('/catalog/timeseries')
    await button(wrapper, 'Rebuild now').trigger('click')
    await settle(8)
    const post = requests.find((request) => request.method === 'POST')!
    expect(post.url).toBe('/orchestrator/flow-runs')
    expect(post.body).toEqual({ flow: 'timeseries-index', force: false })
    expect(wrapper.text()).toContain('Rebuild queued.')
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.text()).toContain('Queued')
    expect(rows[0]!.text()).toContain('Manual')
    expect(wrapper.text()).toContain('is in progress')

    await button(wrapper, 'Rebuild now').trigger('click')
    await settle(8)
    expect(wrapper.text()).toContain(
      'A rebuild is already running; it is listed below.',
    )
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
  })
})

describe('the timeseries index by role', () => {
  it('shows an editor the status and series, no run history, no rebuild and no engine request', async () => {
    const { wrapper } = await open('/catalog/timeseries', ['catalog-editor'])
    expect(wrapper.text()).toContain('20 Nov 2026')
    expect(wrapper.text()).not.toContain('Run history')
    expect(wrapper.text()).not.toContain('Rebuild now')
    expect(
      requests.filter((request) => request.url.startsWith('/orchestrator')),
    ).toEqual([])
  })

  it('lets a viewer read the history but not rebuild', async () => {
    const { wrapper } = await open('/catalog/timeseries', [
      'catalog-editor',
      'pipeline-viewer',
    ])
    expect(wrapper.text()).toContain('Run history')
    expect(wrapper.text()).not.toContain('Rebuild now')
  })
})

describe('the build history of the timeseries index', () => {
  function history(total: number) {
    const base = orchestratorExamples.listFlowRuns.items[0]!
    const all = Array.from({ length: total }, (_, index) => ({
      ...base,
      id: `0193a4c2-7d1e-7b3a-9c41-${String(index).padStart(12, '0')}`,
    }))
    server.use(
      http.get('*/orchestrator/flow-runs', ({ request }) =>
        numberedResponse(all, new URL(request.url)),
      ),
    )
  }

  it('turns numbered pages and keeps the page in the address', async () => {
    history(30)
    const { wrapper, router } = await open('/catalog/timeseries')
    expect(wrapper.findAll('tbody tr')).toHaveLength(20)
    expect(pagerSummary(wrapper, 'above')).toBe('1–20 of 30')
    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(8)
    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    expect(pagerSummary(wrapper, 'above')).toBe('21–30 of 30')
    expect(router.currentRoute.value.query).toEqual({ page: '2' })
    const asked = requests.filter((r) => r.url === '/orchestrator/flow-runs')
    expect(asked.at(-1)!.search).toContain('pagenumber=2&pagesize=20')
  })

  it('opens the page of the link and changes the page size from the first page', async () => {
    history(30)
    const { wrapper, router } = await open('/catalog/timeseries?page=2')
    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    expect(pagerSummary(wrapper, 'below')).toBe('21–30 of 30')
    await pagerButton(wrapper, 'Page 1').trigger('click')
    await settle(8)
    expect(wrapper.findAll('tbody tr')).toHaveLength(20)
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('shows the last page for a link past it and leaves the address as it is', async () => {
    history(30)
    const { wrapper, router } = await open('/catalog/timeseries?page=9')
    await settle(8)
    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    expect(router.currentRoute.value.query).toEqual({ page: '9' })
  })

  it('asks for the newest run on its own only away from the first page', async () => {
    history(30)
    const { wrapper } = await open('/catalog/timeseries')
    const single = () =>
      requests.filter(
        (request) =>
          request.url === '/orchestrator/flow-runs' &&
          /[?&]pagesize=1(&|$)/.test(request.search),
      ).length
    expect(single()).toBe(0)
    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(8)
    expect(single()).toBeGreaterThan(0)
  })

  it('does not take the rows of another page for the newest run while the first page loads', async () => {
    const base = orchestratorExamples.listFlowRuns.items[0]!
    const running = { ...base, status: 'running' }
    const done = { ...base, status: 'succeeded' }
    server.use(
      http.get('*/orchestrator/flow-runs', async ({ request }) => {
        const params = new URL(request.url).searchParams
        const rows = (items: unknown[]) =>
          HttpResponse.json({
            items,
            total: 30,
            totalPages: 2,
            pagenumber: Number(params.get('pagenumber')),
            pagesize: Number(params.get('pagesize')),
          })
        if (params.get('pagenumber') === '2') return rows([running, done])
        if (params.get('pagesize') === '1') return rows([done])
        await delay(800)
        return rows([done])
      }),
    )
    const { wrapper } = await open('/catalog/timeseries?page=2')
    expect(wrapper.text()).not.toContain('is in progress')
    await pagerButton(wrapper, 'Page 1').trigger('click')
    await settle(4)
    expect(wrapper.text()).not.toContain('is in progress')
  })
})
