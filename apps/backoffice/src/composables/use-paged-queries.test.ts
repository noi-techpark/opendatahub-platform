import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { orchestratorExamples } from '../../test/mocks/contract-examples.ts'
import { server } from '../../test/mocks/server.ts'
import { settle } from '../../test/support.ts'
import type { RunListFilter } from './engine-filters.ts'
import { useAdminDatasets, useAdminDistributions } from './use-admin.ts'
import {
  readRunPage,
  useAllRevisions,
  useFlowRuns,
  useRevisions,
} from './use-engine.ts'

const seen: URL[] = []
let unmount: (() => void) | undefined

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', ({ request }) => {
    seen.push(new URL(request.url))
  })
})

afterEach(() => {
  unmount?.()
  unmount = undefined
  server.events.removeAllListeners()
})

function inSetup<T>(setup: () => T) {
  let value!: T
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  const wrapper = mount(
    defineComponent({
      setup() {
        value = setup()
        return () => h('div')
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } },
  )
  unmount = () => wrapper.unmount()
  return value
}

const asked = (path: string) => seen.filter((url) => url.pathname === path)

describe('the numbered lists', () => {
  it('ask for the page and page size and give back the total and the pages', async () => {
    const page = ref(3)
    const size = ref(20)
    const datasets = inSetup(() => useAdminDatasets(ref(''), page, size))
    await settle()
    const first = asked('/v1/datasets')[0]!
    expect(first.searchParams.get('pagenumber')).toBe('3')
    expect(first.searchParams.get('pagesize')).toBe('20')
    expect(first.searchParams.has('limit')).toBe(false)
    expect(first.searchParams.has('cursor')).toBe(false)
    expect(datasets.data.value).toMatchObject({
      pagenumber: 3,
      pagesize: 20,
    })
    expect(datasets.data.value?.total).toBeGreaterThan(0)
    expect(datasets.data.value?.totalPages).toBeGreaterThan(0)
  })

  it('keep the page on screen while the next one loads', async () => {
    const page = ref(1)
    const datasets = inSetup(() => useAdminDatasets(ref(''), page, ref(1)))
    await settle()
    const first = datasets.data.value
    expect(first?.pagenumber).toBe(1)
    page.value = 2
    await nextTick()
    expect(datasets.isPlaceholderData.value).toBe(true)
    expect(datasets.data.value).toBe(first)
    await settle()
    expect(datasets.data.value?.pagenumber).toBe(2)
    expect(datasets.isPlaceholderData.value).toBe(false)
  })

  it('show no rows of another filter while its page loads', async () => {
    const q = ref('')
    const datasets = inSetup(() => useAdminDatasets(q, ref(1), ref(50)))
    await settle()
    expect(datasets.data.value).toBeDefined()
    q.value = 'no-such-dataset-anywhere'
    await nextTick()
    expect(datasets.isPlaceholderData.value).toBe(false)
  })

  it('page the distributions of one dataset', async () => {
    inSetup(() =>
      useAdminDistributions(ref('parking-stations'), ref(2), ref(50)),
    )
    await settle()
    const request = asked('/v1/distributions')[0]!
    expect(request.searchParams.get('datasetId')).toBe('parking-stations')
    expect(request.searchParams.get('pagenumber')).toBe('2')
  })

  it('page the revisions of a flow', async () => {
    const page = ref(2)
    const revisions = inSetup(() =>
      useRevisions('flows', 'content', true, page),
    )
    await settle()
    const request = asked('/orchestrator/flows/content/revisions')[0]!
    expect(request.searchParams.get('pagenumber')).toBe('2')
    expect(request.searchParams.get('pagesize')).toBe('20')
    expect(revisions.data.value?.pagenumber).toBe(2)
  })
})

describe('the runs, read by cursor', () => {
  const filter: RunListFilter = {
    flow: '',
    distributionId: '',
    datasetId: '',
    trigger: '',
    status: [],
    hideDismissed: false,
    since: 'any',
  }
  const run = orchestratorExamples.listFlowRuns.items[0]!

  it('send the cursor and the limit of the page and no page number', async () => {
    const cursor = ref('c2')
    const limit = ref(50)
    inSetup(() => useFlowRuns(filter, true, { cursor, limit }))
    await settle()
    const request = asked('/orchestrator/flow-runs')[0]!
    expect(request.searchParams.get('cursor')).toBe('c2')
    expect(request.searchParams.get('limit')).toBe('50')
    expect(request.searchParams.has('pagenumber')).toBe(false)
  })

  it('send no cursor for the first page', async () => {
    inSetup(() => useFlowRuns(filter))
    await settle()
    const request = asked('/orchestrator/flow-runs')[0]!
    expect(request.searchParams.has('cursor')).toBe(false)
    expect(request.searchParams.get('limit')).toBe('20')
  })

  it('end the list at a page that reaches behind the time window', async () => {
    const old = { ...run, queuedAt: '2000-01-01T00:00:00Z' }
    server.use(
      http.get('*/orchestrator/flow-runs', () =>
        HttpResponse.json({ items: [run, old], nextCursor: 'more' }),
      ),
    )
    const runs = inSetup(() =>
      useFlowRuns({ ...filter, since: '24h' }, true, {}),
    )
    await settle()
    expect(runs.data.value?.nextCursor).toBeUndefined()
  })

  it('hand on the cursor of a page that stays inside the window', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs', () =>
        HttpResponse.json({ items: [run], nextCursor: 'more' }),
      ),
    )
    const runs = inSetup(() => useFlowRuns(filter))
    await settle()
    expect(runs.data.value?.nextCursor).toBe('more')
  })

  it('read a page for a walk through the cache, cut at the window like the list', async () => {
    const client = new QueryClient()
    const old = { ...run, queuedAt: '2000-01-01T00:00:00Z' }
    server.use(
      http.get('*/orchestrator/flow-runs', () =>
        HttpResponse.json({ items: [run, old], nextCursor: 'more' }),
      ),
    )
    const paging = { cursor: 'c2', limit: 20 }
    const first = await readRunPage(client, { ...filter, since: '24h' }, paging)
    expect(first.nextCursor).toBeUndefined()
    const unbounded = await readRunPage(client, filter, paging)
    expect(unbounded.nextCursor).toBe('more')
    await readRunPage(client, filter, paging)
    expect(asked('/orchestrator/flow-runs')).toHaveLength(2)
  })
})

describe('every revision for a picker', () => {
  it('reads page after page at the largest page size', async () => {
    const revisions = inSetup(() => useAllRevisions('flows', 'content'))
    await settle()
    const requests = asked('/orchestrator/flows/content/revisions')
    expect(requests.length).toBeGreaterThan(0)
    expect(requests[0]!.searchParams.get('pagesize')).toBe('200')
    expect(revisions.data.value?.length).toBeGreaterThan(0)
  })
})
