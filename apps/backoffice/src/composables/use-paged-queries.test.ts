import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { orchestratorExamples } from '../../test/mocks/contract-examples.ts'
import { server } from '../../test/mocks/server.ts'
import { settle } from '../../test/support.ts'
import type { RunListFilter } from './engine-filters.ts'
import { useAdminCollections, useAdminDatasets } from './use-admin.ts'
import { useAllRevisions, useFlowRuns, useRevisions } from './use-engine.ts'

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
    const collections = inSetup(() => useAdminCollections(ref(''), page, size))
    await settle()
    const first = asked('/v1/collections')[0]!
    expect(first.searchParams.get('pagenumber')).toBe('3')
    expect(first.searchParams.get('pagesize')).toBe('20')
    expect(first.searchParams.has('limit')).toBe(false)
    expect(first.searchParams.has('cursor')).toBe(false)
    expect(collections.data.value).toMatchObject({
      pagenumber: 3,
      pagesize: 20,
    })
    expect(collections.data.value?.total).toBeGreaterThan(0)
    expect(collections.data.value?.totalPages).toBeGreaterThan(0)
  })

  it('keep the page on screen while the next one loads', async () => {
    const page = ref(1)
    const collections = inSetup(() =>
      useAdminCollections(ref(''), page, ref(1)),
    )
    await settle()
    const first = collections.data.value
    expect(first?.pagenumber).toBe(1)
    page.value = 2
    await nextTick()
    expect(collections.isPlaceholderData.value).toBe(true)
    expect(collections.data.value).toBe(first)
    await settle()
    expect(collections.data.value?.pagenumber).toBe(2)
    expect(collections.isPlaceholderData.value).toBe(false)
  })

  it('show no rows of another filter while its page loads', async () => {
    const q = ref('')
    const collections = inSetup(() => useAdminCollections(q, ref(1), ref(50)))
    await settle()
    expect(collections.data.value).toBeDefined()
    q.value = 'no-such-collection-anywhere'
    await nextTick()
    expect(collections.isPlaceholderData.value).toBe(false)
  })

  it('page the datasets of one collection', async () => {
    inSetup(() => useAdminDatasets(ref('parking-stations'), ref(2), ref(50)))
    await settle()
    const request = asked('/v1/datasets')[0]!
    expect(request.searchParams.get('collectionId')).toBe('parking-stations')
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

describe('the runs, paged by number', () => {
  const filter: RunListFilter = {
    flow: '',
    datasetId: '',
    collectionId: '',
    trigger: '',
    status: [],
    hideDismissed: false,
    since: 'any',
  }
  const run = orchestratorExamples.listFlowRuns.items[0]!
  const answer = (items: unknown[], pagenumber = 1) =>
    http.get('*/orchestrator/flow-runs', () =>
      HttpResponse.json({
        items,
        total: 90,
        totalPages: 5,
        pagenumber,
        pagesize: 20,
      }),
    )

  it('ask for the page and page size and no cursor or limit', async () => {
    const page = ref(2)
    const pagesize = ref(50)
    inSetup(() => useFlowRuns(filter, true, { page, pagesize }))
    await settle()
    const request = asked('/orchestrator/flow-runs')[0]!
    expect(request.searchParams.get('pagenumber')).toBe('2')
    expect(request.searchParams.get('pagesize')).toBe('50')
    expect(request.searchParams.has('limit')).toBe(false)
    expect(request.searchParams.has('cursor')).toBe(false)
  })

  it('ask for the first page of 20 by default', async () => {
    inSetup(() => useFlowRuns(filter))
    await settle()
    const request = asked('/orchestrator/flow-runs')[0]!
    expect(request.searchParams.get('pagenumber')).toBe('1')
    expect(request.searchParams.get('pagesize')).toBe('20')
  })

  it('ask for the time window as queuedAfter, from the moment of the request', async () => {
    const before = Date.now()
    inSetup(() => useFlowRuns({ ...filter, since: '24h' }))
    await settle()
    const after = asked('/orchestrator/flow-runs')[0]!.searchParams.get(
      'queuedAfter',
    )!
    expect(Math.abs(Date.parse(after) - (before - 86_400_000))).toBeLessThan(
      60_000,
    )
  })

  it('send no queuedAfter for any time', async () => {
    inSetup(() => useFlowRuns(filter))
    await settle()
    expect(
      asked('/orchestrator/flow-runs')[0]!.searchParams.has('queuedAfter'),
    ).toBe(false)
  })

  it('hand on the pages and the total of the engine as they are', async () => {
    server.use(answer([run]))
    const runs = inSetup(() => useFlowRuns({ ...filter, since: '24h' }))
    await settle()
    expect(runs.data.value?.totalPages).toBe(5)
    expect(runs.data.value?.total).toBe(90)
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
