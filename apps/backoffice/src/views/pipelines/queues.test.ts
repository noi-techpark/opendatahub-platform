import type { VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { orchestratorExamples } from '../../../test/mocks/contract-examples.ts'
import { server } from '../../../test/mocks/server.ts'
import { mountApp, settle } from '../../../test/support.ts'
import { button } from '../../../test/queries.ts'
import type { Role } from '../../access/roles.ts'
import type { EngineQueues } from '../../composables/engine-types.ts'
import { queuesInterval } from '../../composables/use-engine-queues.ts'

const example = orchestratorExamples.getEngineQueues as EngineQueues
let cleanup: (() => void) | undefined
let reads = 0

beforeEach(() => {
  reads = 0
  server.events.on('request:start', ({ request }) => {
    if (new URL(request.url).pathname === '/orchestrator/queues') reads++
  })
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
  vi.useRealTimers()
})

async function open(path = '/catalog/pipelines/queues', roles?: Role[]) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(10)
  return mounted
}

function answer(body: EngineQueues) {
  server.use(http.get('*/orchestrator/queues', () => HttpResponse.json(body)))
}

function fail() {
  server.use(
    http.get('*/orchestrator/queues', () =>
      HttpResponse.json(
        { title: 'Internal Server Error', status: 500, detail: 'engine down' },
        {
          status: 500,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
    ),
  )
}

// A failed read is tried twice more, a second and then two seconds later.
async function passRetries() {
  await vi.advanceTimersByTimeAsync(3_500)
  await settle(10)
}

const flowRows = (wrapper: VueWrapper) =>
  wrapper
    .findAll('tr[data-flow]')
    .map(
      (row) =>
        `${row.attributes('data-flow')}${row.attributes('data-current') === 'true' ? '' : ' (older)'}`,
    )

function header(wrapper: VueWrapper, label: string) {
  const found = wrapper
    .findAll('th[aria-sort]')
    .find((item) => item.find('button').text() === label)
  if (!found) throw new Error(`No sortable header ${label}`)
  return found
}

function chip(wrapper: VueWrapper, label: string) {
  const found = wrapper
    .findAll('button[aria-pressed]')
    .find((item) => item.text().startsWith(label))
  if (!found) throw new Error(`No chip ${label}`)
  return found
}

describe('the queues', () => {
  it('shows the totals, every run queue, the step pools and the database pools', async () => {
    const { wrapper } = await open()
    expect(wrapper.find('h1').text()).toBe('Queues')
    const totals = wrapper.find('section[aria-label="Engine totals"]')
    expect(totals.text()).toContain('13 of 16')
    expect(totals.text()).toContain('219')
    expect(totals.text()).toContain('6 min 30 s')
    expect(totals.text()).toContain('1,379')
    expect(totals.text()).toContain('10:15:00')

    expect(flowRows(wrapper)).toEqual(['probe', 'content'])
    const probe = wrapper.find('tr[data-flow="probe"]')
    expect(probe.find('th[scope="row"]').text()).toContain(
      'Probe the access URL of a distribution',
    )
    expect(probe.text()).toContain('12 of 12')
    expect(probe.text()).toContain('Backlog')
    expect(probe.text()).toContain('6 min 30 s')
    expect(probe.find('time').attributes('datetime')).toBe(
      '2026-12-01T10:08:30Z',
    )
    expect(probe.text()).toContain('21.4 s')
    const runs = probe.find('a[aria-label="Queued and running runs of probe"]')
    expect(runs.attributes('href')).toBe(
      '/catalog/pipelines/runs?status=queued,running&flow=probe',
    )
    expect(wrapper.find('tr[data-flow="content"]').text()).toContain('Running')

    expect(wrapper.text()).toContain('catalog.engine.steps.builtin')
    expect(wrapper.text()).toContain(
      'Background work (runner, scheduler, sweeps)',
    )
    expect(wrapper.text()).toContain('6 of 6')
    expect(wrapper.text()).toContain('every replica has pools of its own')
  })

  it('marks a queue of an older revision', async () => {
    answer({
      ...example,
      flows: [
        ...example.flows,
        {
          ...example.flows[0]!,
          current: false,
          cap: 6,
          revisions: [2],
          queued: 5,
          state: 'waiting',
        },
      ],
    })
    const { wrapper } = await open()
    expect(flowRows(wrapper)).toEqual(['probe', 'probe (older)', 'content'])
    const older = wrapper.find('tr[data-current="false"]')
    expect(older.text()).toContain('Older revision')
    expect(older.text()).toContain('revision 2')
    expect(older.text()).toContain('Waiting')
  })

  it('sorts by a column header and keeps the order in the URL', async () => {
    const { wrapper, router } = await open()
    expect(header(wrapper, 'Queued').attributes('aria-sort')).toBe('descending')
    expect(header(wrapper, 'Flow').attributes('aria-sort')).toBe('none')

    await header(wrapper, 'Flow').find('button').trigger('click')
    await settle()
    expect(router.currentRoute.value.query).toMatchObject({
      sort: 'flow',
      order: 'asc',
    })
    expect(header(wrapper, 'Flow').attributes('aria-sort')).toBe('ascending')
    expect(flowRows(wrapper)).toEqual(['content', 'probe'])

    await header(wrapper, 'Flow').find('button').trigger('click')
    await settle()
    expect(header(wrapper, 'Flow').attributes('aria-sort')).toBe('descending')
    expect(flowRows(wrapper)).toEqual(['probe', 'content'])
  })

  it('opens sorted and filtered as a shared link says', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/queues?sort=flow&order=asc&backlog=1',
    )
    expect(header(wrapper, 'Flow').attributes('aria-sort')).toBe('ascending')
    expect(flowRows(wrapper)).toEqual(['probe'])
  })

  it('shows only the flows with a backlog when asked', async () => {
    const { wrapper, router } = await open()
    const backlog = chip(wrapper, 'Only flows with a backlog')
    expect(backlog.text()).toContain('(1)')
    await backlog.trigger('click')
    await settle()
    expect(router.currentRoute.value.query).toMatchObject({ backlog: '1' })
    expect(flowRows(wrapper)).toEqual(['probe'])
  })

  it('says so when no flow has a backlog under the filter', async () => {
    answer({ ...example, flows: [example.flows[1]!] })
    const { wrapper } = await open('/catalog/pipelines/queues?backlog=1')
    expect(wrapper.text()).toContain('No flow has a backlog.')
    expect(wrapper.find('tr[data-flow]').exists()).toBe(false)
  })

  it('says so when the engine has no active flow', async () => {
    answer({ ...example, flows: [] })
    const { wrapper } = await open()
    expect(wrapper.text()).toContain('No flow is active')
    expect(wrapper.find('tr[data-flow]').exists()).toBe(false)
    expect(wrapper.text()).toContain('catalog.engine.steps.script')
  })
})

describe('refreshing the queues', () => {
  it('reads again every 10 s until paused, and again on resume', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { wrapper, router } = await open()
    expect(reads).toBe(1)
    expect(wrapper.text()).toContain('Refreshes every 10 s')

    await vi.advanceTimersByTimeAsync(queuesInterval)
    await settle()
    expect(reads).toBe(2)

    await button(wrapper, 'Pause auto-refresh').trigger('click')
    await settle()
    expect(router.currentRoute.value.query).toMatchObject({ live: '0' })
    expect(wrapper.text()).toContain('Auto-refresh paused')
    await vi.advanceTimersByTimeAsync(queuesInterval * 3)
    await settle()
    expect(reads).toBe(2)

    await button(wrapper, 'Resume auto-refresh').trigger('click')
    await settle()
    expect(router.currentRoute.value.query.live).toBeUndefined()
    expect(reads).toBe(3)
  })

  it('stays paused when a link says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { wrapper } = await open('/catalog/pipelines/queues?live=0')
    await vi.advanceTimersByTimeAsync(queuesInterval * 2)
    await settle()
    expect(reads).toBe(1)
    expect(wrapper.text()).toContain('Auto-refresh paused')
  })

  it('keeps the last figures and calls them stale when a refresh fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { wrapper } = await open('/catalog/pipelines/queues?live=0')
    fail()
    await button(wrapper, 'Refresh now').trigger('click')
    await passRetries()
    const stale = wrapper.find('[role="status"]')
    expect(stale.text()).toContain('These figures may be out of date')
    expect(stale.text()).toContain('engine down')
    expect(flowRows(wrapper)).toEqual(['probe', 'content'])
  })
})

describe('the queues page', () => {
  it('shows the error with a retry when the first read fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fail()
    const { wrapper } = await open()
    await passRetries()
    expect(wrapper.find('[role="alert"]').text()).toContain('engine down')
    expect(wrapper.find('tr[data-flow]').exists()).toBe(false)

    server.resetHandlers()
    await button(wrapper, 'Try again').trigger('click')
    await settle(10)
    expect(flowRows(wrapper)).toEqual(['probe', 'content'])
  })

  it('is listed and opened for a pipeline viewer', async () => {
    const { wrapper } = await open('/catalog/pipelines/queues', [
      'pipeline-viewer',
    ])
    expect(
      wrapper.find('aside nav a[href="/catalog/pipelines/queues"]').exists(),
    ).toBe(true)
    expect(flowRows(wrapper)).toEqual(['probe', 'content'])
  })

  it('is neither listed nor opened for a catalog editor without an engine role', async () => {
    const { wrapper } = await open('/catalog/pipelines/queues', [
      'catalog-editor',
    ])
    expect(
      wrapper.find('aside nav a[href="/catalog/pipelines/queues"]').exists(),
    ).toBe(false)
    expect(wrapper.find('h1').text()).toBe(
      'This page needs a role you do not hold',
    )
    expect(wrapper.text()).toContain('It needs pipeline-viewer')
    expect(reads).toBe(0)
  })
})
