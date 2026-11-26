import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/mocks/server.ts'
import { mockRunIds } from '../../test/mocks/engine.ts'
import { settle } from '../../test/support.ts'
import { ApiError } from '../api/result.ts'
import type { FlowRun } from './engine-types.ts'
import { session } from '../session.ts'
import {
  engineOrigin,
  useCreateTestRun,
  useRetriedAs,
  useRetryRun,
} from './use-engine.ts'

let unmount: (() => void) | undefined
const bodies: unknown[] = []

beforeEach(() => {
  bodies.length = 0
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'POST')
      bodies.push(
        await request
          .clone()
          .json()
          .catch(() => undefined),
      )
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

async function load(id: string) {
  const response = await session.fetch(
    `${engineOrigin}/orchestrator/flow-runs/${id}`,
  )
  return ((await response.json()) as { run: FlowRun }).run
}

let running: FlowRun

beforeEach(async () => {
  running = await load(mockRunIds.running)
})

describe('retrying', () => {
  it('answers the new run, which reuses the retried one', async () => {
    const retry = inSetup(() => useRetryRun())
    const queued = await retry.mutateAsync({
      runId: mockRunIds.failedScript,
      fromStep: 'geometry',
      force: true,
    })
    expect(bodies).toEqual([{ fromStep: 'geometry', force: true }])
    expect(queued.id).not.toBe(mockRunIds.failedScript)
    expect(queued).toMatchObject({
      trigger: 'retry',
      reuseFrom: mockRunIds.failedScript,
      rerunSteps: ['geometry', 'write'],
    })
    const retried = await load(mockRunIds.failedScript)
    expect(retried.dismissed).toBe(true)
    expect(retried.dismissReason).toBe(`retried as ${queued.id}`)
  })

  it('refuses a retry once a test run that writes is the latest run, as the engine does', async () => {
    const create = inSetup(() => useCreateTestRun())
    const test = await create.mutateAsync({
      flow: 'content',
      distributionId: 'museums.pois',
      dryRun: false,
    })
    expect(test).toMatchObject({ trigger: 'test', mode: 'normal' })
    const retry = inSetup(() => useRetryRun())
    const error = await retry
      .mutateAsync({ runId: mockRunIds.failedWrite, force: true })
      .catch((caught: unknown) => caught)
    expect((error as ApiError).kind).toBe('newer-run')
  })

  it('lets a retry through when the later test run was a dry run', async () => {
    const create = inSetup(() => useCreateTestRun())
    await create.mutateAsync({
      flow: 'content',
      distributionId: 'museums.pois',
      dryRun: true,
    })
    const retry = inSetup(() => useRetryRun())
    const queued = await retry.mutateAsync({
      runId: mockRunIds.failedWrite,
      force: true,
    })
    expect(queued.trigger).toBe('retry')
  })

  it('throws the conflict with its problem type', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/:id/retry', () =>
        HttpResponse.json(
          {
            type: 'https://opendatahub.com/problems/newer-run',
            title: 'Conflict',
            status: 409,
            detail: 'a newer run exists',
          },
          { status: 409 },
        ),
      ),
    )
    const retry = inSetup(() => useRetryRun())
    const error = await retry
      .mutateAsync({ runId: mockRunIds.failedWrite })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe('newer-run')
  })
})

describe('finding the retry of a run', () => {
  it('finds nothing for a run nobody retried, and the retry after one', async () => {
    const run = ref<FlowRun | undefined>(await load(mockRunIds.failedScript))
    const found = inSetup(() => useRetriedAs(run))
    await settle()
    expect(found.data.value).toBeNull()

    const retry = inSetup(() => useRetryRun())
    const queued = await retry.mutateAsync({ runId: mockRunIds.failedScript })
    const again = inSetup(() => useRetriedAs(run))
    await settle()
    expect(again.data.value?.id).toBe(queued.id)
  })

  it('pages past the newest retries of the flow to find the one of this run', async () => {
    const source = await load(mockRunIds.failedScript)
    const retry = (id: string, reuseFrom: string | undefined): FlowRun => ({
      ...source,
      id,
      trigger: 'retry',
      status: 'succeeded',
      queuedAt: '2030-01-01T00:00:00Z',
      ...(reuseFrom ? { reuseFrom } : {}),
    })
    const pages: Record<string, FlowRun[]> = {
      '1': [retry('a', 'other-1'), retry('b', 'other-2')],
      '2': [retry('c', 'other-3')],
      '3': [retry('d', source.id)],
    }
    const asked: (string | null)[] = []
    server.use(
      http.get('*/orchestrator/flow-runs', ({ request }) => {
        const number = new URL(request.url).searchParams.get('pagenumber')
        asked.push(number)
        return HttpResponse.json({
          items: pages[number ?? '1'],
          total: 5,
          totalPages: 3,
          pagenumber: Number(number),
          pagesize: 50,
        })
      }),
    )
    const found = inSetup(() => useRetriedAs(ref<FlowRun | undefined>(source)))
    await settle(6)
    expect(found.data.value?.id).toBe('d')
    expect(asked).toEqual(['1', '2', '3'])
  })

  it('stops paging at runs older than the one asked about', async () => {
    const source = await load(mockRunIds.failedScript)
    const asked: (string | null)[] = []
    server.use(
      http.get('*/orchestrator/flow-runs', ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('pagenumber'))
        return HttpResponse.json({
          items: [
            {
              ...source,
              id: 'old',
              trigger: 'retry',
              queuedAt: '2000-01-01T00:00:00Z',
            },
          ],
          total: 500,
          totalPages: 10,
          pagenumber: 1,
          pagesize: 50,
        })
      }),
    )
    const found = inSetup(() => useRetriedAs(ref<FlowRun | undefined>(source)))
    await settle(6)
    expect(found.data.value).toBeNull()
    expect(asked).toEqual(['1'])
  })

  it('does not ask while the run is active or still unknown', async () => {
    const unknown = inSetup(() => useRetriedAs(ref<FlowRun | undefined>()))
    const active = inSetup(() =>
      useRetriedAs(ref<FlowRun | undefined>(running)),
    )
    await settle(3)
    expect(unknown.fetchStatus.value).toBe('idle')
    expect(active.fetchStatus.value).toBe('idle')
  })
})

describe('test runs that reuse', () => {
  it('sends reuseFrom, untilStep and rerunSteps and answers the new run', async () => {
    const create = inSetup(() => useCreateTestRun())
    const queued = await create.mutateAsync({
      flow: 'content',
      revision: 7,
      distributionId: 'activities-and-pois.content',
      reuseFrom: mockRunIds.failedScript,
      untilStep: 'geometry',
      rerunSteps: ['geometry'],
      dryRun: true,
    })
    expect(bodies[0]).toMatchObject({
      reuseFrom: mockRunIds.failedScript,
      untilStep: 'geometry',
      rerunSteps: ['geometry'],
    })
    expect(queued).toMatchObject({
      trigger: 'test',
      reuseFrom: mockRunIds.failedScript,
      rerunSteps: ['geometry'],
      mode: 'dry-run',
    })
  })

  it('refuses a test run that writes and reuses an older run', async () => {
    const create = inSetup(() => useCreateTestRun())
    const error = await create
      .mutateAsync({
        flow: 'content',
        revision: 7,
        distributionId: 'museums.pois',
        reuseFrom: mockRunIds.succeeded,
        dryRun: false,
      })
      .catch((caught: unknown) => caught)
    expect((error as ApiError).kind).toBe('newer-run')
  })
})
