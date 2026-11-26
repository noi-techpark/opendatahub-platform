import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../../access/roles.ts'
import { orchestratorExamples } from '../../../test/mocks/contract-examples.ts'
import { mockRunIds } from '../../../test/mocks/engine.ts'
import { server } from '../../../test/mocks/server.ts'
import { field, pagerButton, pagerSummary } from '../../../test/queries.ts'
import { config } from '../../session.ts'
import { mountApp, settle } from '../../../test/support.ts'

interface Seen {
  method: string
  path: string
  search: URLSearchParams
  body?: unknown
  lastEventId: string | null
}

// The first run page lays its graph out, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 20_000 })

let cleanup: (() => void) | undefined
let roles: Role[] = ['catalog-editor', 'pipeline-author']
const seen: Seen[] = []

beforeEach(() => {
  seen.length = 0
  roles = ['catalog-editor', 'pipeline-author']
  server.events.on('request:start', async ({ request }) => {
    const url = new URL(request.url)
    seen.push({
      method: request.method,
      path: url.pathname,
      search: url.searchParams,
      body:
        request.method === 'POST'
          ? await request
              .clone()
              .json()
              .catch(() => undefined)
          : undefined,
      lastEventId: request.headers.get('Last-Event-ID'),
    })
  })
})

afterEach(() => {
  Reflect.deleteProperty(config, 'traceUrlTemplate')
  cleanup?.()
  cleanup = undefined
  server.events.removeAllListeners()
})

function signInAs(held: Role[]) {
  roles = held
}

// The run detail page opens on the graph; most of these specs read the step list.
async function open(path: string, wait = 8, view: 'graph' | 'list' = 'list') {
  const mounted = await mountApp(path, { roles })
  cleanup = mounted.cleanup
  await settle(wait)
  const switcher = mounted.wrapper
    .findAll('button')
    .find((item) => item.text() === 'List')
  if (view === 'list' && switcher) {
    await switcher.trigger('click')
    await settle(2)
  }
  return mounted
}

function button(wrapper: VueWrapper, text: string) {
  const found = wrapper
    .findAll('button')
    .find(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
  if (!found) throw new Error(`No button ${text}`)
  return found
}

function hasButton(wrapper: VueWrapper, text: string) {
  return wrapper
    .findAll('button')
    .some(
      (item) =>
        item.text().includes(text) ||
        item.attributes('aria-label')?.includes(text),
    )
}

const requestsTo = (method: string, path: string | RegExp) =>
  seen.filter(
    (item) =>
      item.method === method &&
      (typeof path === 'string' ? item.path === path : path.test(item.path)),
  )

function dialogOf(title: string) {
  const found = [...document.querySelectorAll('[role="dialog"]')].find(
    (item) => item.querySelector('h2')?.textContent === title,
  )
  if (!found) throw new Error(`No dialog ${title}`)
  return new DOMWrapper(found)
}

function itemRow(
  wrapper: Pick<VueWrapper, 'find'> | Pick<DOMWrapper<Element>, 'find'>,
  item: number,
) {
  const cell = wrapper.find(`[data-item="${item}"]`)
  return new DOMWrapper(cell.element.closest('tr')!)
}

const detailPath = (id: string) => `/catalog/pipelines/runs/${id}`
const rows = (wrapper: VueWrapper) => wrapper.findAll('tbody tr')

describe('a recovered session', () => {
  it('loads the engine queries of the page again', async () => {
    const { session } = await open('/catalog/pipelines/runs')
    const count = () =>
      seen.filter((request) => request.path === '/orchestrator/flow-runs')
        .length
    const before = count()
    expect(before).toBeGreaterThan(0)
    session.recovered.set(session.recovered.get() + 1)
    await settle(4)
    expect(count()).toBeGreaterThan(before)
  })
})

describe('flow runs list', () => {
  it('shows failed runs nobody dismissed by default', async () => {
    const { wrapper } = await open('/catalog/pipelines/runs')
    const request = requestsTo('GET', '/orchestrator/flow-runs')[0]!
    expect(request.search.getAll('status')).toEqual(['failed'])
    expect(request.search.get('dismissed')).toBe('false')
    expect(wrapper.find('h1').text()).toBe('Runs')
    expect(rows(wrapper)).toHaveLength(3)
    expect(wrapper.find('table').text()).not.toContain('timeseries.example')
    expect(wrapper.find('table').text()).toContain('Failed at write')
    expect(wrapper.find('table').text()).toContain('503 Service Unavailable')
    const link = wrapper.find(`a[href="${detailPath(mockRunIds.failedWrite)}"]`)
    expect(link.text()).toContain('content')
  })

  it('filters by trigger and dataset too, in the query and the request', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/runs')
    const trigger = wrapper
      .findAll('select')
      .find((item) => item.text().includes('Any trigger'))!
    await trigger.setValue('schedule')
    const dataset = wrapper
      .findAll('label')
      .find((item) => item.text() === 'Dataset')!
    await wrapper
      .find(`#${CSS.escape(dataset.attributes('for')!)}`)
      .setValue('museums')
    await wrapper.find('form[aria-label="Filter runs"]').trigger('submit')
    await settle(8)
    expect(router.currentRoute.value.query).toMatchObject({
      trigger: 'schedule',
      dataset: 'museums',
    })
    const last = requestsTo('GET', '/orchestrator/flow-runs').at(-1)!
    expect(last.search.get('trigger')).toBe('schedule')
    expect(last.search.get('datasetId')).toBe('museums')
  })

  it('switches between the views', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/runs')
    const views = () =>
      wrapper.findAll('[aria-label="Run views"] button').map((item) => ({
        text: item.text(),
        on: item.attributes('data-state') === 'on',
      }))
    expect(views()).toEqual([
      { text: 'Needs attention', on: true },
      { text: 'All runs', on: false },
    ])
    await wrapper
      .findAll('[aria-label="Run views"] button')
      .find((item) => item.text() === 'All runs')!
      .trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query.status).toBe('')
    expect(views()[1]!.on).toBe(true)
    expect(rows(wrapper).length).toBeGreaterThan(3)
  })

  it('switches the views through the address and keeps the parameters of other tools', async () => {
    const { wrapper, router } = await open(
      '/catalog/pipelines/runs?utm_source=mail',
    )
    const views = () =>
      wrapper
        .findAll('[aria-label="Run views"] button')
        .find((item) => item.text() === 'All runs')!
    await views().trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({
      utm_source: 'mail',
      status: '',
      dismissed: 'all',
    })
    await wrapper
      .findAll('[aria-label="Run views"] button')
      .find((item) => item.text() === 'Needs attention')!
      .trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({ utm_source: 'mail' })
  })

  it('reads a status that is no status as the default list', async () => {
    const { router } = await open('/catalog/pipelines/runs?status=bogus')
    const last = requestsTo('GET', '/orchestrator/flow-runs').at(-1)!
    expect(last.search.getAll('status')).toEqual(['failed'])
    expect(router.currentRoute.value.query).toEqual({ status: 'bogus' })
  })

  it('applies filters to the query and the request', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/runs')
    await field(wrapper, 'Flow').setValue('probe')
    const failedBox = wrapper
      .findAll('input[type="checkbox"]')
      .find((box) =>
        box.element.closest('label')?.textContent?.includes('Failed'),
      )!
    await failedBox.setValue(false)
    const succeeded = wrapper
      .findAll('input[type="checkbox"]')
      .find((box) =>
        box.element.closest('label')?.textContent?.includes('Succeeded'),
      )!
    await succeeded.setValue(true)
    await wrapper.find('form[aria-label="Filter runs"]').trigger('submit')
    await settle(8)
    expect(router.currentRoute.value.query).toEqual({
      status: 'succeeded',
      flow: 'probe',
    })
    const last = requestsTo('GET', '/orchestrator/flow-runs').at(-1)!
    expect(last.search.getAll('status')).toEqual(['succeeded'])
    expect(last.search.get('flow')).toBe('probe')
    expect(rows(wrapper).length).toBeGreaterThan(0)
    expect(wrapper.find('tbody').text()).not.toContain('content')
  })

  it('pages through all runs by cursor, with the page and cursor in the address', async () => {
    const { wrapper, router } = await open(
      '/catalog/pipelines/runs?status=&dismissed=all',
    )
    expect(rows(wrapper)).toHaveLength(20)
    expect(pagerSummary(wrapper, 'above')).toBe('Page 1')
    expect(
      pagerButton(wrapper, 'Previous page').attributes('disabled'),
    ).toBeDefined()
    expect(
      requestsTo('GET', '/orchestrator/flow-runs')[0]!.search.get('limit'),
    ).toBe('20')

    await pagerButton(wrapper, 'Next page').trigger('click')
    await settle(8)
    expect(rows(wrapper)).toHaveLength(12)
    const query = router.currentRoute.value.query
    expect(query).toMatchObject({ page: '2' })
    expect(query.cursor).toBeTruthy()
    expect(
      requestsTo('GET', '/orchestrator/flow-runs').at(-1)!.search.get('cursor'),
    ).toBe(query.cursor)
    expect(pagerSummary(wrapper, 'below')).toBe('Page 2')
    expect(
      pagerButton(wrapper, 'Next page').attributes('disabled'),
    ).toBeDefined()

    await pagerButton(wrapper, 'Previous page').trigger('click')
    await settle(8)
    expect(rows(wrapper)).toHaveLength(20)
    expect(router.currentRoute.value.query).not.toHaveProperty('cursor')

    router.go(-1)
    await settle(8)
    expect(rows(wrapper)).toHaveLength(12)
    expect(router.currentRoute.value.query).toMatchObject({ page: '2' })
  })

  it('opens the page a link names and can go back to the first', async () => {
    const cursor = btoa('20')
    const { wrapper, router } = await open(
      `/catalog/pipelines/runs?status=&dismissed=all&page=2&cursor=${cursor}`,
    )
    expect(rows(wrapper)).toHaveLength(12)
    expect(pagerSummary(wrapper, 'above')).toBe('Page 2')
    await pagerButton(wrapper, 'Page 1').trigger('click')
    await settle(8)
    expect(rows(wrapper)).toHaveLength(20)
    expect(router.currentRoute.value.query).toEqual({
      status: '',
      dismissed: 'all',
    })
  })

  it('starts again at the first page when a filter changes', async () => {
    const cursor = btoa('20')
    const { wrapper, router } = await open(
      `/catalog/pipelines/runs?status=&dismissed=all&page=2&cursor=${cursor}`,
    )
    await field(wrapper, 'Flow').setValue('probe')
    await wrapper.find('form[aria-label="Filter runs"]').trigger('submit')
    await settle(8)
    const query = router.currentRoute.value.query
    expect(query).not.toHaveProperty('page')
    expect(query).not.toHaveProperty('cursor')
    expect(query).toMatchObject({ flow: 'probe' })
  })

  it('offers the first page when a cursor leads past the last run', async () => {
    const cursor = btoa('500')
    const { wrapper, router } = await open(
      `/catalog/pipelines/runs?status=&dismissed=all&page=9&cursor=${cursor}`,
    )
    expect(rows(wrapper)).toHaveLength(0)
    await button(wrapper, 'Back to the first page').trigger('click')
    await settle(8)
    expect(rows(wrapper)).toHaveLength(20)
    expect(router.currentRoute.value.query).not.toHaveProperty('cursor')
  })

  it('repairs a link whose page and cursor disagree, and shows the first page meanwhile', async () => {
    const lost = await open(
      '/catalog/pipelines/runs?status=&dismissed=all&page=3',
    )
    await vi.waitFor(() =>
      expect(lost.router.currentRoute.value.query).not.toHaveProperty('page'),
    )
    await settle(8)
    expect(rows(lost.wrapper)).toHaveLength(20)
    expect(pagerSummary(lost.wrapper, 'above')).toBe('Page 1')
    lost.cleanup()

    const cursorOnly = await open(
      `/catalog/pipelines/runs?status=&dismissed=all&cursor=${btoa('20')}`,
    )
    await vi.waitFor(() =>
      expect(cursorOnly.router.currentRoute.value.query).not.toHaveProperty(
        'cursor',
      ),
    )
    await settle(8)
    expect(rows(cursorOnly.wrapper)).toHaveLength(20)
    expect(
      requestsTo('GET', '/orchestrator/flow-runs').every(
        (request) => !request.search.has('cursor'),
      ),
    ).toBe(true)
  })

  it('offers the first page when the page that is open fails to load', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs', ({ request }) =>
        new URL(request.url).searchParams.has('cursor')
          ? HttpResponse.json(
              {
                type: 'https://opendatahub.com/problems/invalid-request',
                title: 'Bad Request',
                status: 400,
                detail: 'the cursor is not valid',
              },
              {
                status: 400,
                headers: { 'Content-Type': 'application/problem+json' },
              },
            )
          : HttpResponse.json({ items: [] }),
      ),
    )
    const { wrapper, router } = await open(
      '/catalog/pipelines/runs?status=&dismissed=all&page=2&cursor=garbled',
    )
    await button(wrapper, 'Back to the first page').trigger('click')
    await settle(8)
    expect(router.currentRoute.value.query).not.toHaveProperty('cursor')
  })

  it('says so when a page asked for by number cannot be read, and stays', async () => {
    const run = orchestratorExamples.listFlowRuns.items[0]!
    server.use(
      http.get('*/orchestrator/flow-runs', ({ request }) =>
        new URL(request.url).searchParams.has('cursor')
          ? HttpResponse.json({ items: [run] })
          : HttpResponse.json(
              {
                type: 'https://opendatahub.com/problems/invalid-request',
                title: 'Bad Request',
                status: 400,
                detail: 'the engine refuses this read',
              },
              {
                status: 400,
                headers: { 'Content-Type': 'application/problem+json' },
              },
            ),
      ),
    )
    const { wrapper, router } = await open(
      `/catalog/pipelines/runs?status=&dismissed=all&page=3&cursor=${btoa('40')}`,
    )
    await pagerButton(wrapper, 'Page 2').trigger('click')
    await settle(8)
    expect(wrapper.text()).toContain('the engine refuses this read')
    expect(router.currentRoute.value.query).toMatchObject({ page: '3' })
  })

  it('cuts the list at the time window', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/runs?status=&dismissed=all&since=1h',
    )
    const text = wrapper.find('tbody').text()
    expect(text).toContain('parking-stations.bolzano.inventory')
    expect(text).not.toContain('archive.example')
    expect(text).not.toContain('activities-and-pois.content')
  })

  it('says so when nothing needs attention', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs', () =>
        HttpResponse.json({ items: [] }),
      ),
    )
    const { wrapper } = await open('/catalog/pipelines/runs')
    expect(wrapper.text()).toContain('No failed run is waiting for attention.')
  })

  it('dismisses a run with a reason and refreshes the list', async () => {
    const { wrapper } = await open('/catalog/pipelines/runs')
    await button(wrapper, 'Dismiss the content run of museums.pois').trigger(
      'click',
    )
    const dialog = dialogOf('Dismiss this run?')
    await dialog.find('textarea').setValue('Upstream outage')
    await dialog.find('form').trigger('submit')
    await settle(8)
    const post = requestsTo(
      'POST',
      new RegExp(`${mockRunIds.failedWrite}/dismiss`),
    )[0]!
    expect(post.body).toEqual({ reason: 'Upstream outage' })
    expect(wrapper.text()).toContain('Dismissed the content run.')
    expect(rows(wrapper)).toHaveLength(2)
  })

  it('shows the global pause banner', async () => {
    server.use(
      http.get('*/orchestrator/pauses', () =>
        HttpResponse.json([
          {
            key: 'global',
            scope: 'global',
            reason: 'Cluster maintenance',
            pausedBy: 'bob',
            pausedAt: '2026-11-22T11:00:00Z',
          },
        ]),
      ),
    )
    const { wrapper } = await open('/catalog/pipelines/runs')
    expect(wrapper.text()).toContain('All pipeline runs are paused')
    expect(wrapper.text()).toContain('Cluster maintenance')
  })

  it('hides dismiss from a viewer and shows it to an operator', async () => {
    signInAs(['pipeline-viewer'])
    const viewer = await open('/catalog/pipelines/runs')
    expect(rows(viewer.wrapper)).toHaveLength(3)
    expect(hasButton(viewer.wrapper, 'Dismiss')).toBe(false)
    viewer.cleanup()
    cleanup = undefined
    signInAs(['pipeline-operator'])
    const operator = await open('/catalog/pipelines/runs')
    expect(hasButton(operator.wrapper, 'Dismiss')).toBe(true)
  })

  it('answers a 403 with the engine message', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs', () =>
        HttpResponse.json(
          {
            title: 'Forbidden',
            status: 403,
            detail: 'this needs the role pipeline-viewer',
          },
          { status: 403 },
        ),
      ),
    )
    const { wrapper } = await open('/catalog/pipelines/runs')
    expect(wrapper.find('[role="alert"]').text()).toContain('pipeline-viewer')
  })
})

describe('flow run detail', () => {
  it('shows the steps as an indented list with status, attempts and errors', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    expect(wrapper.find('h1').text()).toBe('content: museums.pois')
    const write = wrapper.find('li[data-step="write"]')
    expect(write.attributes('style')).toContain('margin-left: 3rem')
    expect(write.text()).toContain('Failed')
    expect(write.text()).toContain('attempt 3 of 3')
    expect(write.text()).toContain('503 Service Unavailable')
    expect(write.text()).toContain('After geometry (features), fetch (records)')
    expect(wrapper.find('li[data-step="fetch"]').attributes('style')).toContain(
      'margin-left: 0rem',
    )
    expect(wrapper.find('[data-test="step-panel"] h2').text()).toBe(
      'Step write',
    )
    expect(wrapper.find('li[data-step="geometry"]').text()).toContain(
      'script content.geometry@4',
    )
  })

  it('shows the run error with its kind', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    expect(wrapper.text()).toContain('Failed at geometry: Memory limit hit')
    expect(wrapper.text()).toContain('memoryMB=512')
    expect(wrapper.text()).toContain('Traceback')
    expect(wrapper.text()).toContain('MemoryError')
  })

  it('selects a step to read its details', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Show details of step fetch').trigger('click')
    expect(wrapper.find('[data-test="step-panel"] h2').text()).toBe(
      'Step fetch',
    )
  })

  it('keeps the selected step and the panel in the address, and opens a link on them', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Show details of step fetch').trigger('click')
    await settle(4)
    expect(router.currentRoute.value.query).toEqual({
      view: 'list',
      sel: 'step:fetch',
    })
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(4)
    expect(router.currentRoute.value.query.panel).toBe('io')
    router.go(-1)
    await settle(6)
    expect(router.currentRoute.value.query.panel).toBeUndefined()
    cleanup?.()
    const reopened = await open(
      `${detailPath(mockRunIds.failedScript)}?view=list&sel=step:geometry&panel=io`,
      8,
      'graph',
    )
    expect(reopened.wrapper.find('[data-test="step-panel"] h2').text()).toBe(
      'Step geometry',
    )
    expect(
      reopened.wrapper
        .findAll('[role="tab"]')
        .find((item) => item.text().includes('Inputs'))!
        .attributes('aria-selected'),
    ).toBe('true')
  })

  it('ignores a selected step the run does not have', async () => {
    const { wrapper } = await open(
      `${detailPath(mockRunIds.failedScript)}?sel=step:nothing&view=list`,
      8,
      'graph',
    )
    expect(wrapper.find('[data-test="step-panel"] h2').text()).not.toBe(
      'Step nothing',
    )
  })

  it('lists the active pauses and forces the retry only after the engine refuses it', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedWrite))
    expect(wrapper.text()).toContain('Source migrating to a new host')
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    expect(requestsTo('POST', /\/retry$/)[0]!.body).toEqual({ force: false })
    expect(wrapper.find('[data-testid="held-by-pause"]').text()).toContain(
      'Held by the pause on rule.content.',
    )
    expect(router.currentRoute.value.path).toBe(
      detailPath(mockRunIds.failedWrite),
    )
    await button(wrapper, 'Retry anyway').trigger('click')
    await settle(8)
    expect(requestsTo('POST', /\/retry$/)[1]!.body).toEqual({ force: true })
  })

  it('retries as a new run, opens it and reuses the steps that succeeded', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(12)
    expect(requestsTo('POST', /\/retry$/)[0]!.body).toEqual({ force: false })
    const path = router.currentRoute.value.path
    expect(path).not.toBe(detailPath(mockRunIds.failedScript))
    expect(path).toMatch(/^\/catalog\/pipelines\/runs\/0193a4e2-/)
    await settle(8)
    expect(wrapper.find('[data-testid="run-outcome"]').text()).toBe('Succeeded')
    const reuse = wrapper.find('[data-testid="reuse-from"]')
    expect(reuse.text()).toContain('Retry of')
    expect(reuse.find('a').attributes('href')).toBe(
      detailPath(mockRunIds.failedScript),
    )
    const fetch = wrapper.find('li[data-step="fetch"]')
    expect(fetch.text()).toContain('Reused')
    expect(fetch.text()).toContain('attempt 0')
    expect(
      fetch.find('a[href^="/catalog/pipelines/runs/"]').attributes('href'),
    ).toBe(detailPath(mockRunIds.failedScript))
    expect(wrapper.find('li[data-step="geometry"]').text()).not.toContain(
      'Reused',
    )
  })

  it('links the retried run to its retry and back, and dismisses it', async () => {
    const first = await open(detailPath(mockRunIds.failedScript))
    await button(first.wrapper, 'Retry failed steps').trigger('click')
    await settle(12)
    const retryPath = first.router.currentRoute.value.path
    first.cleanup()
    cleanup = undefined
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    await settle(6)
    const link = wrapper.find('[data-testid="retried-as"] a')
    expect(link.attributes('href')).toBe(retryPath)
    expect(wrapper.text()).toContain(`retried as ${retryPath.split('/').pop()}`)
    expect(hasButton(wrapper, 'Dismiss')).toBe(false)
  })

  it('retries from a chosen step: that step and what follows run, the rest is reused', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Retry from here at step geometry').trigger('click')
    await settle(12)
    const post = requestsTo('POST', /\/retry$/)[0]!
    expect(post.body).toEqual({ fromStep: 'geometry', force: false })
    expect(router.currentRoute.value.path).toMatch(/0193a4e2-/)
    await settle(8)
    expect(wrapper.find('[data-testid="rerun-steps"]').text()).toBe(
      'geometry, write',
    )
    expect(wrapper.find('li[data-step="fetch"]').text()).toContain('Reused')
    expect(wrapper.find('li[data-step="geometry"]').text()).toContain(
      'Succeeded',
    )
  })

  it('shows a refused retry', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/:id/retry', () =>
        HttpResponse.json(
          { title: 'Conflict', status: 409, detail: 'run is running' },
          { status: 409 },
        ),
      ),
    )
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toBe('run is running')
    expect(hasButton(wrapper, 'Retry anyway')).toBe(false)
  })

  it('offers no override when another run is active, only when a pause holds the retry', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/:id/retry', () =>
        HttpResponse.json(
          {
            type: 'https://opendatahub.com/problems/run-active',
            title: 'Conflict',
            status: 409,
            detail: 'run 0193a4c2 of content is active; retry after it ends',
          },
          {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toContain('is active')
    expect(wrapper.text()).not.toContain('Held by pause')
    expect(hasButton(wrapper, 'Retry anyway')).toBe(false)
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    expect(requestsTo('POST', /\/retry$/)[1]!.body).toEqual({ force: false })
  })

  it('names every pause that holds the retry', async () => {
    server.use(
      http.post('*/orchestrator/flow-runs/:id/retry', () =>
        HttpResponse.json(
          {
            type: 'https://opendatahub.com/problems/paused',
            title: 'Conflict',
            status: 409,
            detail: 'held',
            pauses: ['global', 'flow:content'],
          },
          {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    expect(wrapper.find('[data-testid="held-by-pause"]').text()).toContain(
      'Held by the pause on all pipelines, the pause on content',
    )
    expect(hasButton(wrapper, 'Retry anyway')).toBe(true)
  })

  it('retries a run whose outputs expired and says every step runs again', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.expired))
    expect(wrapper.text()).toContain('every step again')
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(12)
    expect(router.currentRoute.value.path).toMatch(/0193a4e2-/)
    await settle(8)
    expect(wrapper.findAll('li[data-step]').length).toBe(3)
    expect(wrapper.text()).not.toContain('Reused')
  })

  it('cancels a running run with a reason', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.running))
    expect(hasButton(wrapper, 'Retry')).toBe(false)
    await button(wrapper, 'Cancel run').trigger('click')
    const dialog = dialogOf('Cancel this run?')
    await dialog.find('textarea').setValue('Source answers with an outage page')
    await dialog.find('form').trigger('submit')
    await settle(8)
    const post = requestsTo('POST', /\/cancel$/)[0]!
    expect(post.body).toEqual({ reason: 'Source answers with an outage page' })
    expect(wrapper.text()).toContain('Cancelling the run.')
    expect(wrapper.find('li[data-step="geometry"]').text()).toContain(
      'Cancelled',
    )
  })

  it('dismisses a failed run', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Dismiss').trigger('click')
    await dialogOf('Dismiss this run?').find('form').trigger('submit')
    await settle(8)
    expect(requestsTo('POST', /\/dismiss$/)[0]!.body).toEqual({})
    expect(wrapper.text()).toContain('Dismissed the run.')
    expect(wrapper.text()).toContain('Dismissed')
    expect(hasButton(wrapper, 'Dismiss')).toBe(false)
  })

  it('starts a new run from a run whose outputs expired', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.expired))
    await button(wrapper, 'Run again').trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[0]!.body).toEqual({
      flow: 'content',
      distributionId: 'archive.example',
      force: false,
    })
    expect(wrapper.text()).toContain('Queued a new run')
  })

  it('offers the same pause override for Run again as for Retry', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Run again').trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[0]!.body).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      force: false,
    })
    expect(wrapper.find('[data-testid="held-by-pause"]').text()).toContain(
      'Held by the pause on rule.content.',
    )
    await button(wrapper, 'Run anyway').trigger('click')
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[1]!.body).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      force: true,
    })
    expect(wrapper.text()).toContain('Queued a new run')
    expect(wrapper.find('[data-testid="held-by-pause"]').exists()).toBe(false)
  })

  it('tests with the outputs of this run: a dry test run that reuses it', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Dry run again, reusing unchanged steps').trigger(
      'click',
    )
    await settle(12)
    expect(requestsTo('POST', '/orchestrator/flow-runs')).toHaveLength(0)
    expect(
      requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body,
    ).toMatchObject({
      flow: 'content',
      reuseFrom: mockRunIds.failedScript,
      dryRun: true,
    })
    expect(router.currentRoute.value.path).toMatch(/0193a4f0-/)
    await settle(8)
    expect(wrapper.find('[data-testid="reuse-from"]').text()).toContain(
      'Reuses outputs of',
    )
    expect(wrapper.text()).toContain('Dry run')
    expect(hasButton(wrapper, 'Retry')).toBe(false)
    expect(hasButton(wrapper, 'Run again')).toBe(false)
    expect(hasButton(wrapper, 'Replay')).toBe(false)
  })

  it('tests one step: it alone runs, the rest comes from this run', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(
      wrapper,
      'Rerun this step dry: geometry, on the same inputs',
    ).trigger('click')
    await settle(12)
    expect(
      requestsTo('POST', '/orchestrator/flow-runs/test')[0]!.body,
    ).toMatchObject({
      reuseFrom: mockRunIds.failedScript,
      untilStep: 'geometry',
      rerunSteps: ['geometry'],
      dryRun: true,
    })
    expect(router.currentRoute.value.path).toMatch(/0193a4f0-/)
    await settle(8)
    expect(wrapper.find('[data-testid="rerun-steps"]').text()).toBe('geometry')
    expect(wrapper.find('li[data-step="fetch"]').text()).toContain('Reused')
    expect(wrapper.find('li[data-step="geometry"]').text()).not.toContain(
      'Reused',
    )
  })

  it('runs no finally step in a test run that stops at a step', async () => {
    const { wrapper, router } = await open(detailPath(mockRunIds.failedScript))
    await button(
      wrapper,
      'Rerun this step dry: geometry, on the same inputs',
    ).trigger('click')
    await settle(20)
    expect(router.currentRoute.value.path).toMatch(/0193a4f0-/)
    expect(wrapper.find('li[data-step="write"]').text()).toContain('Skipped')
  })

  it.each([['newer-run', 'a newer run exists', 'Start a new run instead']])(
    'explains a %s conflict on retry',
    async (kind, detail, shown) => {
      server.use(
        http.post('*/orchestrator/flow-runs/:id/retry', () =>
          HttpResponse.json(
            {
              type: `https://opendatahub.com/problems/${kind}`,
              title: 'Conflict',
              status: 409,
              detail,
            },
            {
              status: 409,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
        ),
      )
      const { wrapper, router } = await open(detailPath(mockRunIds.failedWrite))
      await button(wrapper, 'Retry failed steps').trigger('click')
      await settle(8)
      expect(wrapper.find('[role="alert"]').text()).toContain(shown)
      expect(hasButton(wrapper, 'Retry anyway')).toBe(false)
      expect(router.currentRoute.value.path).toBe(
        detailPath(mockRunIds.failedWrite),
      )
    },
  )

  it('refuses to retry a run that a newer run followed, using the mock engine', async () => {
    const first = await open(detailPath(mockRunIds.failedWrite))
    await button(first.wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    await button(first.wrapper, 'Retry anyway').trigger('click')
    await settle(12)
    first.cleanup()
    cleanup = undefined
    const { wrapper } = await open(detailPath(mockRunIds.cancelled))
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(8)
    await button(wrapper, 'Retry anyway').trigger('click')
    await settle(8)
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'Start a new run instead',
    )
  })

  it('shows the finally steps apart, after the others, with the run outcome', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    expect(wrapper.find('[data-testid="run-outcome"]').text()).toBe(
      'Failed at step geometry',
    )
    const groups = wrapper.findAll(
      'section[aria-labelledby="steps-heading"] > ol',
    )
    expect(groups).toHaveLength(2)
    expect(
      groups[0]!
        .findAll('li[data-step]')
        .map((li) => li.attributes('data-step')),
    ).toEqual(['fetch', 'geometry'])
    expect(
      groups[1]!
        .findAll('li[data-step]')
        .map((li) => li.attributes('data-step')),
    ).toEqual(['write'])
    expect(wrapper.text()).toContain('Finally steps')
    expect(
      wrapper.find('li[data-step="write"] button[aria-label]').exists(),
    ).toBe(true)
    expect(wrapper.find('li[data-step="write"]').text()).not.toContain(
      'Retry from here',
    )
    await button(wrapper, 'Show details of step write').trigger('click')
    expect(wrapper.find('[data-testid="finally-notice"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="step-panel"]').text()).toContain(
      'Finally step',
    )
  })

  it('says a finally step failed the run', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    expect(wrapper.find('[data-testid="run-outcome"]').text()).toBe(
      'Failed in the finally step write',
    )
  })

  it('shows a reused step of the contract with its link, in the panel too', async () => {
    const base = orchestratorExamples.getFlowRun
    const reusedFrom = {
      runId: '0193a4b0-5c2d-7a10-8e21-3f4a5b6c7d8e',
      stepRunId: '0193a4b0-6000-7a10-8e21-3f4a5b6c7d90',
    }
    server.use(
      http.get('*/orchestrator/flow-runs/:runId/steps/:stepId/io', () =>
        HttpResponse.json({
          ...orchestratorExamples.getStepIO,
          stepId: 'fetch',
          attempt: 0,
          reusedFrom,
        }),
      ),
      http.get('*/orchestrator/flow-runs/:runId', () =>
        HttpResponse.json({
          ...base,
          run: {
            ...base.run,
            status: 'succeeded',
            trigger: 'retry',
            reuseFrom: reusedFrom.runId,
            steps: [{ stepId: 'fetch', status: 'succeeded', attempts: 0 }],
          },
          stepRuns: [{ ...base.stepRuns[0]!, attempt: 0, reusedFrom }],
        }),
      ),
    )
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    const row = wrapper.find('li[data-step="fetch"]')
    expect(row.text()).toContain('Reused')
    expect(row.find('a').attributes('href')).toBe(
      `/catalog/pipelines/runs/${reusedFrom.runId}`,
    )
    await settle(4)
    expect(wrapper.find('[data-testid="reused-notice"]').text()).toContain(
      'took the recorded outputs',
    )
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(8)
    expect(wrapper.text()).toContain('did not execute the step')
  })

  it('shows a viewer no action and no way to download', async () => {
    signInAs(['pipeline-viewer'])
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    for (const label of ['Retry', 'Cancel', 'Dismiss', 'Run again'])
      expect(hasButton(wrapper, label), label).toBe(false)
    expect(wrapper.find('h1').text()).toBe('content: museums.pois')
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(8)
    expect(wrapper.text()).toContain(
      'Samples and downloads need the operator role.',
    )
    expect(hasButton(wrapper, 'Download')).toBe(false)
  })

  it('gives an operator retry, dismiss and downloads', async () => {
    signInAs(['pipeline-operator'])
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    expect(hasButton(wrapper, 'Retry failed steps')).toBe(true)
    expect(hasButton(wrapper, 'Dismiss')).toBe(true)
  })

  it('says when a run does not exist', async () => {
    const { wrapper } = await open(
      detailPath('0193a4d0-ffff-7000-8000-000000000000'),
    )
    expect(wrapper.text()).toContain('No such run')
  })

  it('links the run and its steps to their traces', async () => {
    Object.assign(config, {
      traceUrlTemplate:
        'https://grafana.example/explore?trace={traceId}&span={spanId}',
    })
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'))
    expect(hrefs).toContain(
      'https://grafana.example/explore?trace=4bf92f3577b34da6a3ce929d0e0e4736&span=',
    )
    expect(hrefs).toContain(
      'https://grafana.example/explore?trace=4bf92f3577b34da6a3ce929d0e0e4736&span=53995c3f42cd8ad8',
    )
  })
})

describe('live logs', () => {
  it('follows a running run, resumes after a drop and shows the end', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.running), 10)
    const bar = wrapper.find('[role="progressbar"]')
    expect(bar.attributes('aria-valuenow')).toBe('62')
    expect(bar.attributes('aria-valuetext')).toBe('320 of 513 records')
    expect(wrapper.find('[role="log"]').text()).toContain(
      'summarising 513 records',
    )
    expect(wrapper.find('[role="log"]').text()).toContain(
      'record has no position',
    )
    expect(wrapper.find('[role="log"]').text()).not.toContain(
      'features written',
    )

    await vi.waitFor(
      () =>
        expect(wrapper.find('[data-test="stream-status"]').text()).toContain(
          'complete log',
        ),
      { timeout: 4000, interval: 100 },
    )
    const streams = requestsTo('GET', /logs\/stream$/)
    expect(streams[0]!.lastEventId).toBeNull()
    expect(streams[1]!.lastEventId).toBe('3')
    await settle(8)
    expect(wrapper.find('[role="log"]').text()).toContain('features written')
    expect(wrapper.find('li[data-step="geometry"]').text()).toContain(
      'Succeeded',
    )
  })

  it('filters entries by level and step', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    await field(wrapper, 'Show').setValue('all')
    const log = () => wrapper.find('[role="log"]').text()
    expect(log()).toContain('crawling 3 pages')
    expect(log()).toContain('record has no position')
    await field(wrapper, 'Show').setValue('step')
    expect(log()).toContain('PUT enhancements/content: 503')
    expect(log()).not.toContain('crawling 3 pages')
    await field(wrapper, 'Level').setValue('error')
    expect(log()).toContain('503')
    await field(wrapper, 'Level').setValue('debug')
  })

  it('tells when the live log is refused', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs/:id/logs/stream', () =>
        HttpResponse.json({ title: 'Forbidden', status: 403 }, { status: 403 }),
      ),
    )
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    expect(wrapper.find('[data-test="stream-status"]').text()).toContain(
      'refused (403)',
    )
    expect(requestsTo('GET', /logs\/stream$/)).toHaveLength(1)
  })
})

describe('step inputs, outputs and comparison', () => {
  async function ioTab(path: string) {
    const mounted = await open(path)
    const tab = mounted.wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(8)
    return mounted
  }

  it('shows inputs, outputs and file samples to an operator', async () => {
    const { wrapper } = await ioTab(detailPath(mockRunIds.failedWrite))
    expect(wrapper.text()).toContain('features.geojsonseq')
    expect(wrapper.text()).toContain('811 kB')
    await button(wrapper, 'Show first 20 lines').trigger('click')
    await settle(8)
    expect(wrapper.find('pre[aria-label^="First lines"]').text()).toContain(
      '"type":"Feature"',
    )
    const sample = requestsTo('GET', /files\/features$/)[0]!
    expect(sample.path).toContain('/steps/geometry/files/features')
    expect(sample.search.get('sample')).toBe('20')
  })

  it('reads an upstream file input from the step that wrote it', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Show details of step geometry').trigger('click')
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(8)
    await button(wrapper, 'Show first 20 lines').trigger('click')
    await settle(8)
    expect(requestsTo('GET', /steps\/fetch\/files\/records$/)).toHaveLength(1)
  })

  it('asks for an input of the step itself by its side', async () => {
    server.use(
      http.get('*/orchestrator/flow-runs/:id/steps/:step/io', ({ params }) =>
        HttpResponse.json({
          runId: params.id,
          stepId: 'write',
          attempt: 1,
          inputs: {
            features: {
              type: 'file',
              file: {
                name: 'in.ndjson',
                size: 10,
                sha256: 'a'.repeat(64),
                mediaType: 'application/x-ndjson',
                sampleURL: `/orchestrator/flow-runs/${String(params.id)}/steps/write/files/features?sample=20&side=input`,
              },
            },
          },
          outputs: {},
        }),
      ),
    )
    const { wrapper } = await ioTab(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Show first 20 lines').trigger('click')
    await settle(8)
    const asked = requestsTo('GET', /steps\/write\/files\/features$/)
    expect(asked).toHaveLength(1)
    expect(asked[0]?.search.get('side')).toBe('input')
  })

  it('downloads a file through the link the engine returns, without buffering it', async () => {
    const create = vi.fn(() => 'blob:mock')
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const saved: { href: string; download: string }[] = []
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        saved.push({ href: this.href, download: this.download })
      })
    const { wrapper } = await ioTab(detailPath(mockRunIds.failedWrite))
    await button(wrapper, 'Download').trigger('click')
    await settle(10)
    click.mockRestore()
    expect(create).not.toHaveBeenCalled()
    expect(saved).toHaveLength(1)
    expect(saved[0]?.href).toMatch(/\/orchestrator\/mock-download\/features$/)
    expect(saved[0]?.download).toBe('features.geojsonseq')
    const asked = requestsTo('GET', /files\/features$/)
    expect(asked).toHaveLength(1)
    expect(asked[0]?.search.get('redirect')).toBe('false')
    expect(requestsTo('GET', /mock-download\/features$/)).toHaveLength(0)
  })

  it('compares the run with the last succeeded one', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedScript))
    await button(wrapper, 'Show details of step geometry').trigger('click')
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Compare'))!
    await tab.trigger('mousedown')
    await settle(8)
    expect(wrapper.text()).toContain('Compared with the last succeeded run')
    expect(wrapper.text()).toContain('features')
    expect(wrapper.text()).toContain('replace /none = 513')
    expect(wrapper.text()).toContain('811 kB, 514 lines, now 0 B, 0 lines')
    expect(
      wrapper.find(`a[href="${detailPath(mockRunIds.succeeded)}"]`).exists(),
    ).toBe(true)
  })

  it('explains when there is nothing to compare with', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.probe))
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Compare'))!
    await tab.trigger('mousedown')
    await settle(8)
    expect(wrapper.text()).toContain('No earlier succeeded run')
  })

  it('moves between tabs with the arrow keys', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.failedWrite))
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    expect(tabs[1]!.attributes('tabindex')).toBe('-1')
    await tabs[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(
      wrapper.findAll('[role="tab"]')[1]!.attributes('aria-selected'),
    ).toBe('true')
    await tabs[1]!.trigger('keydown', { key: 'End' })
    expect(
      wrapper.findAll('[role="tab"]')[2]!.attributes('aria-selected'),
    ).toBe('true')
  })
})

describe('items of a forEach step', () => {
  const failedFeeds = () => detailPath(mockRunIds.gbfsFailed)

  it('summarises the items in the step list and lists them under the step panel', async () => {
    const { wrapper } = await open(failedFeeds())
    expect(wrapper.find('li[data-step="feed"]').text()).toContain(
      '5 items: 1 failed, 3 succeeded, 1 skipped',
    )
    const items = wrapper.find('[data-testid="step-items"]')
    expect(items.findAll('tbody tr')).toHaveLength(5)
    expect(itemRow(items, 3).text()).toContain('Failed')
    expect(itemRow(items, 3).text()).toContain('503')
    expect(itemRow(items, 4).text()).toContain('Skipped: not-reached')
  })

  it('opens the failed item when the link names an item the step does not have', async () => {
    const { wrapper } = await open(
      `${failedFeeds()}?item=99&view=list`,
      8,
      'graph',
    )
    expect(wrapper.find('[data-test="step-panel"]').text()).toContain('Item 3')
    expect(wrapper.find('[data-test="step-panel"]').text()).not.toContain(
      'Item 99',
    )
    const named = await open(`${failedFeeds()}?item=1&view=list`, 8, 'graph')
    expect(named.wrapper.find('[data-test="step-panel"]').text()).toContain(
      'Item 1',
    )
  })

  it('opens the failed item first, with its error and its own logs', async () => {
    const { wrapper } = await open(failedFeeds())
    expect(wrapper.find('[data-test="step-panel"]').text()).toContain('Item 3')
    expect(wrapper.find('[data-item="3"]').classes()).toContain('ring-1')
    const logs = wrapper.find('ol[aria-label], [role="tabpanel"]').text()
    expect(logs).toContain(
      'GET https://gbfs.otp.opendatahub.com/bz/2.1/free_bike_status.json: 503',
    )
    expect(logs).not.toContain('system_information.json')
  })

  it('reads the inputs and outputs of the chosen item', async () => {
    const { wrapper } = await open(failedFeeds())
    await button(wrapper, 'Show details of item 1').trigger('click')
    await settle(4)
    const tab = wrapper
      .findAll('[role="tab"]')
      .find((item) => item.text().includes('Inputs'))!
    await tab.trigger('mousedown')
    await settle(8)
    const request = requestsTo('GET', /steps\/feed\/io$/).at(-1)!
    expect(request.search.get('item')).toBe('1')
    expect(wrapper.text()).toContain('station_information.json')
    await button(wrapper, 'Show first 20 lines').trigger('click')
    await settle(8)
    const sample = requestsTo('GET', /steps\/feed\/files\/snapshot$/)[0]!
    expect(sample.search.get('item')).toBe('1')
  })

  it('retries and reuses the items that succeeded, running the failed and the unreached ones', async () => {
    const { wrapper, router } = await open(failedFeeds())
    await button(wrapper, 'Retry failed steps').trigger('click')
    await settle(12)
    expect(router.currentRoute.value.path).toMatch(/0193a4e2-/)
    await settle(8)
    await button(wrapper, 'Show details of step feed').trigger('click')
    await settle(4)
    const items = wrapper.find('[data-testid="step-items"]')
    for (const index of [0, 1, 2])
      expect(itemRow(items, index).text()).toContain('Reused')
    for (const index of [3, 4]) {
      expect(itemRow(items, index).text()).toContain('Succeeded')
      expect(itemRow(items, index).text()).not.toContain('Reused')
    }
    expect(wrapper.find('li[data-step="feed"]').text()).toContain(
      '5 items: 5 succeeded',
    )
  })

  it('forces every item when the retry starts at the step', async () => {
    const { wrapper } = await open(failedFeeds())
    await button(wrapper, 'Retry from here at step feed').trigger('click')
    await settle(12)
    await settle(8)
    await button(wrapper, 'Show details of step feed').trigger('click')
    await settle(4)
    const items = wrapper.find('[data-testid="step-items"]')
    expect(items.text()).not.toContain('Reused')
    expect(wrapper.find('li[data-step="discover"]').text()).toContain('Reused')
  })

  it('shows the progress of the items that run', async () => {
    const { wrapper } = await open(detailPath(mockRunIds.gbfsRunning))
    const items = wrapper.find('[data-testid="step-items"]')
    expect(itemRow(items, 2).text()).toContain('240 of 960 KiB')
    expect(itemRow(items, 4).text()).toContain('Pending')
  })
})
