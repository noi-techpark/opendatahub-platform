import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { engine } from '../../composables/use-engine.ts'
import { server } from '../../../test/mocks/server.ts'
import { pagerButton, pagerSummary } from '../../../test/queries.ts'
import { afterDebounce, mountApp, settle } from '../../../test/support.ts'
import type { Role } from '../../access/roles.ts'

interface Seen {
  method: string
  path: string
  search: URLSearchParams
  body?: unknown
}

type Scope = VueWrapper | DOMWrapper<Element>

let cleanup: (() => void) | undefined
const seen: Seen[] = []

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', async ({ request }) => {
    const url = new URL(request.url)
    seen.push({
      method: request.method,
      path: decodeURIComponent(url.pathname),
      search: url.searchParams,
      body: ['POST', 'PUT'].includes(request.method)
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

async function open(path: string, roles?: Role[], wait = 14) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(wait)
  return mounted
}

const requestsTo = (method: string, path: string | RegExp) =>
  seen.filter(
    (item) =>
      item.method === method &&
      (typeof path === 'string' ? item.path === path : path.test(item.path)),
  )

function row(wrapper: Scope, id: string) {
  const found = wrapper.find(`article[data-distribution="${id}"]`)
  if (!found.exists()) throw new Error(`No row for ${id}`)
  return found
}

const rowIds = (wrapper: Scope) =>
  wrapper
    .findAll('article[data-distribution]')
    .map((item) => item.attributes('data-distribution'))

// The table row of one flow in a distribution card, found by the flow name it carries.
function flowRow(card: Scope, flow: string) {
  const cell = card.find(`[data-flow="${flow}"]`)
  const found = cell.exists() ? cell.element.closest('tr') : null
  return new DOMWrapper<Element>(found)
}

function flowCell(card: Scope, flow: string) {
  const found = flowRow(card, flow)
  if (!found.exists()) throw new Error(`No flow ${flow}`)
  return found
}

function button(wrapper: Scope, label: string) {
  const found = wrapper
    .findAll('button')
    .find((item) => item.attributes('aria-label') === label)
  if (!found) throw new Error(`No button ${label}`)
  return found
}

function dialogOf(title: string) {
  const found = [...document.body.querySelectorAll('[role="dialog"]')].find(
    (item) => item.querySelector('h2')?.textContent?.trim() === title,
  )
  if (!found) throw new Error(`No dialog ${title}`)
  return new DOMWrapper(found)
}

function chip(wrapper: VueWrapper, label: string) {
  const found = wrapper
    .findAll('button[aria-pressed]')
    .find((item) => item.text().startsWith(label))
  if (!found) throw new Error(`No chip ${label}`)
  return found
}

const path = '/catalog/pipelines/distributions'
const pauseSwitch = (flow: string, id: string) =>
  `button[role="switch"][aria-label="${flow} for ${id} active"]`

describe('changing one distribution from the tab', () => {
  it('offers Change schedule… and Change settings… on every flow, to an author', async () => {
    const { wrapper } = await open(`${path}?q=museums`)
    const probe = flowCell(row(wrapper, 'museums.pois'), 'probe')
    expect(
      button(probe, 'Change schedule… of probe for museums.pois').text(),
    ).toBe('Change schedule…')
    expect(
      button(probe, 'Change settings… of probe for museums.pois').text(),
    ).toBe('Change settings…')
    expect(probe.text()).not.toMatch(/override/i)
  })

  it('gives the distribution its own binding behind the scenes and edits it', async () => {
    const { wrapper } = await open(`${path}?q=museums`)
    const card = row(wrapper, 'museums.pois')
    await button(
      flowCell(card, 'probe'),
      'Change schedule… of probe for museums.pois',
    ).trigger('click')
    await settle(8)
    const dialog = new DOMWrapper(
      document.body.querySelector('[data-testid="change-flow-dialog"]')!,
    )
    await dialog.find('select').setValue('manual')
    await dialog.trigger('submit')
    await settle(10)
    expect(
      requestsTo(
        'POST',
        '/orchestrator/bindings/rule.probe.any.any/override',
      )[0]?.body,
    ).toEqual({ distributionId: 'museums.pois' })
    expect(
      requestsTo(
        'PUT',
        '/orchestrator/bindings/distribution.probe.museums.pois/schedule',
      )[0]?.body,
    ).toEqual({ schedule: null, version: 1 })
    expect(card.text()).toContain(
      'Changed the schedule of probe for museums.pois.',
    )
  })

  it('leaves the settings to authors', async () => {
    const { wrapper } = await open(`${path}?q=museums`, ['pipeline-operator'])
    const probe = flowCell(row(wrapper, 'museums.pois'), 'probe')
    expect(
      probe
        .findAll('button')
        .some((item) => item.text() === 'Change schedule…'),
    ).toBe(true)
    expect(
      probe
        .findAll('button')
        .some((item) => item.text() === 'Change settings…'),
    ).toBe(false)
  })
})

describe('the distributions tab', () => {
  it('lists every distribution with its flows, schedule and last run', async () => {
    const { wrapper } = await open(path)
    expect(rowIds(wrapper)).toHaveLength(23)
    const museums = row(wrapper, 'museums.pois')
    expect(museums.text()).toContain('Open Data Hub content')
    expect(flowCell(museums, 'content').text()).toContain('every 6 hours')
    expect(flowCell(museums, 'content').text()).toContain(
      'museums.pois · own schedule',
    )
    expect(flowCell(museums, 'probe').text()).toContain('Every distribution')
    expect(flowCell(museums, 'content').text()).toMatch(
      /Failed|Succeeded|Running/,
    )
  })

  it('asks the engine once for every listed distribution, not once for each', async () => {
    const { wrapper } = await open(path)
    expect(requestsTo('GET', /\/distributions\/[^/]+\/flows$/)).toHaveLength(0)
    const asked = requestsTo('GET', '/orchestrator/distribution-flows')
    expect(asked).toHaveLength(1)
    expect(asked[0]!.search.get('pagesize')).toBe('200')
    expect(asked[0]!.search.get('pagenumber')).toBe('1')
    expect(requestsTo('GET', '/orchestrator/bindings')).toHaveLength(1)
    expect(requestsTo('GET', '/orchestrator/schedules')).toHaveLength(0)
    expect(wrapper.find('[data-testid="summary"]').text()).toContain(
      'The engine resolved them in 1 request.',
    )
  })

  it('passes the standard and the nature to the engine, so the answer is the narrowed list', async () => {
    await open(`${path}?standard=gtfs&nature=static`)
    const asked = requestsTo('GET', '/orchestrator/distribution-flows')
    expect(asked.at(-1)!.search.get('standard')).toBe('gtfs')
    expect(asked.at(-1)!.search.get('nature')).toBe('static')
    expect(asked.at(-1)!.search.has('flow')).toBe(false)
  })

  it('shows what the engine says when it cannot resolve a flow', async () => {
    const { wrapper } = await open(path)
    const siri = row(wrapper, 'sta-public-transport.siri-et')
    expect(siri.text()).toContain('Nothing runs for this distribution')
    expect(siri.text()).toContain('is not declared by revision')
    expect(
      siri
        .find('button[aria-label="Run probe for sta-public-transport.siri-et"]')
        .attributes('disabled'),
    ).toBeDefined()
  })

  it('says a deactivated flow is inactive in every row it applies to', async () => {
    await engine.POST('/orchestrator/flows/{flow}/deactivate', {
      params: { path: { flow: 'probe' } },
      body: { message: 'Source moving' },
    })
    const { wrapper } = await open(`${path}?q=museums`)
    const card = row(wrapper, 'museums.pois')
    expect(flowRow(card, 'probe').exists()).toBe(true)
    expect(card.find('[data-error="probe"]').text()).toContain(
      'probe is inactive: nothing runs for this distribution',
    )
    expect(
      card
        .find('button[aria-label="Run probe for museums.pois"]')
        .attributes('disabled'),
    ).toBeDefined()
    expect(flowCell(card, 'content').text()).not.toContain('inactive')
  })

  it('shows the engine error on every row when it cannot resolve them', async () => {
    server.use(
      http.get('*/orchestrator/distribution-flows', () =>
        HttpResponse.json(
          { title: 'Boom', status: 400, detail: 'catalog unreachable' },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open(path)
    expect(
      row(wrapper, 'museums.pois')
        .find('[data-testid="resolution-error"]')
        .text(),
    ).toContain('catalog unreachable')
    expect(wrapper.findAll('[data-testid="resolution-error"]')).toHaveLength(23)
  })

  it('lists a distribution the engine does not know yet as one nothing applies to', async () => {
    server.use(
      http.get('*/orchestrator/distribution-flows', () =>
        HttpResponse.json({ items: [] }),
      ),
    )
    const { wrapper } = await open(path)
    expect(row(wrapper, 'museums.pois').text()).toContain(
      'No flow applies to this distribution.',
    )
  })

  it('lists the next scheduled runs across the flows', async () => {
    const { wrapper } = await open(path)
    const next = wrapper.find('[data-testid="next-runs"]')
    expect(next.findAll('li').length).toBeGreaterThan(0)
    expect(next.findAll('li').length).toBeLessThanOrEqual(6)
    expect(next.text()).toContain('probe')
  })
})

describe('a long catalog', () => {
  function many() {
    server.use(
      http.get('*/v1/distributions', () =>
        HttpResponse.json({
          items: Array.from({ length: 60 }, (_, index) => ({
            id: `bulk.item-${String(index).padStart(2, '0')}`,
            datasetId: 'bulk',
            title: { en: `Item ${index}` },
            standard: { name: 'gtfs' },
            mediaType: 'application/zip',
            nature: 'static',
            lifecycle: 'supported',
            closed: false,
            accessURL: 'https://example.org/feed.zip',
            health: 'unknown',
          })),
          total: 60,
          totalPages: 1,
          pagenumber: 1,
          pagesize: 200,
        }),
      ),
      http.get('*/orchestrator/distribution-flows', ({ request }) => {
        const pagenumber = Number(
          new URL(request.url).searchParams.get('pagenumber') ?? 1,
        )
        const start = (pagenumber - 1) * 50
        const items = Array.from({ length: 60 }, (_, index) => ({
          distributionId: `bulk.item-${String(index).padStart(2, '0')}`,
          standard: 'gtfs',
          nature: 'static',
          lifecycle: 'supported',
          flows: [],
        })).slice(start, start + 50)
        return HttpResponse.json({
          items,
          total: 60,
          totalPages: 2,
          pagenumber,
          pagesize: 50,
        })
      }),
    )
  }

  it('resolves everything in a few requests and shows one page of rows at a time', async () => {
    many()
    const { wrapper, router } = await open(`${path}?pagesize=20`)
    expect(rowIds(wrapper)).toHaveLength(20)
    expect(pagerSummary(wrapper, 'above')).toBe('1–20 of 60')
    expect(requestsTo('GET', '/orchestrator/distribution-flows')).toHaveLength(
      2,
    )
    expect(requestsTo('GET', /\/distributions\/[^/]+\/flows$/)).toHaveLength(0)
    await pagerButton(wrapper, 'Page 3').trigger('click')
    await settle(14)
    expect(rowIds(wrapper)).toHaveLength(20)
    expect(rowIds(wrapper)[0]).toBe('bulk.item-40')
    expect(pagerSummary(wrapper, 'below')).toBe('41–60 of 60')
    expect(router.currentRoute.value.query).toEqual({
      pagesize: '20',
      page: '3',
    })
    expect(requestsTo('GET', '/orchestrator/distribution-flows')).toHaveLength(
      2,
    )
  })

  it('starts again at the first page when a filter changes, and shows the last page for a page past the end', async () => {
    many()
    const { wrapper, router } = await open(`${path}?pagesize=20&page=3`)
    await wrapper
      .find('input[type="search"], input[type="text"]')
      .setValue('item-5')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toMatchObject({ q: 'item-5' }),
    )
    expect(router.currentRoute.value.query).not.toHaveProperty('page')
    await router.push(`${path}?pagesize=20&page=9`)
    await settle(6)
    expect(router.currentRoute.value.query).toMatchObject({ page: '9' })
    expect(rowIds(wrapper)).not.toHaveLength(0)
  })

  it('needs no more requests when a filter reads what the engine says', async () => {
    many()
    const { wrapper } = await open(`${path}?none=1`, undefined, 30)
    expect(requestsTo('GET', '/orchestrator/distribution-flows')).toHaveLength(
      2,
    )
    expect(wrapper.find('[data-testid="summary"]').text()).toContain(
      '60 of 60 distributions',
    )
  })
})

describe('filters in the address', () => {
  it('narrows by flow and shows only that flow in each row', async () => {
    const { wrapper } = await open(`${path}?flow=content`)
    expect(rowIds(wrapper)).toEqual([
      'activities-and-pois.pois',
      'museums.pois',
    ])
    expect(flowRow(row(wrapper, 'museums.pois'), 'probe').exists()).toBe(false)
    expect(wrapper.find('[data-testid="next-runs"]').text()).toContain(
      'Next runs of content',
    )
  })

  it('narrows by standard, nature and text on the server and the page', async () => {
    const { wrapper } = await open(`${path}?standard=gbfs&nature=realtime`)
    expect(rowIds(wrapper)).toEqual([
      'bike-sharing.bolzano',
      'bike-sharing.merano',
    ])
    const list = requestsTo('GET', '/v1/distributions')[0]!
    expect(list.search.getAll('standard')).toEqual(['gbfs'])
    expect(list.search.getAll('nature')).toEqual(['realtime'])
    cleanup?.()
    const typed = await open(`${path}?q=merano`)
    expect(rowIds(typed.wrapper)).toEqual(['bike-sharing.merano'])
  })

  it('finds distributions no flow applies to', async () => {
    const { wrapper } = await open(`${path}?none=1`)
    expect(rowIds(wrapper)).toEqual(['sta-public-transport.netex'])
    expect(wrapper.text()).toContain('No flow applies to this distribution.')
  })

  it('finds the distributions a pause holds', async () => {
    const { wrapper } = await open(`${path}?paused=1`)
    expect(rowIds(wrapper)).toEqual([
      'activities-and-pois.pois',
      'museums.pois',
    ])
  })

  it('says which binding holds a flow, with a link to it', async () => {
    const { wrapper } = await open(`${path}?q=museums`)
    const held = row(wrapper, 'museums.pois').find('[data-testid="held-by"]')
    expect(held.text()).toContain(
      'Held by the pause on Every distribution (Open Data Hub content, Static)',
    )
    expect(held.find('a').attributes('href')).toBe(
      '/catalog/pipelines/bindings/rule.content.opendatahub-content.static',
    )
  })

  it('narrows by the status of the last run, and by no run', async () => {
    const { wrapper } = await open(`${path}?status=none&flow=probe`)
    expect(rowIds(wrapper)).not.toContain('museums.pois')
    expect(rowIds(wrapper).length).toBeGreaterThan(5)
  })

  it('writes the form into the address', async () => {
    const { wrapper, router } = await open(path)
    const search = wrapper.find('input[type="search"], input[type="text"]')
    await search.setValue('bike')
    await afterDebounce()
    await settle(4)
    expect(router.currentRoute.value.query).toEqual({ q: 'bike' })
    await chip(wrapper, 'Paused only').trigger('click')
    await settle(4)
    expect(router.currentRoute.value.query).toEqual({ q: 'bike', paused: '1' })
  })

  it('says so when nothing matches', async () => {
    const { wrapper } = await open(`${path}?q=nothing-like-this`)
    expect(wrapper.text()).toContain('No distribution matches these filters.')
  })
})

describe('acting from a row', () => {
  it('pauses one flow of a distribution through an override of its binding, and resumes it', async () => {
    const { wrapper } = await open(`${path}?q=merano`, ['pipeline-operator'])
    const merano = row(wrapper, 'bike-sharing.merano')
    const label = pauseSwitch('probe', 'bike-sharing.merano')
    await merano.find(label).trigger('click')
    await settle(3)
    const dialog = dialogOf('Pause probe for bike-sharing.merano?')
    await dialog.find('textarea').setValue('Host migration')
    await dialog.find('form').trigger('submit')
    await settle(20)
    expect(
      requestsTo(
        'POST',
        '/orchestrator/bindings/rule.probe.any.any/override',
      )[0]?.body,
    ).toEqual({ distributionId: 'bike-sharing.merano' })
    expect(requestsTo('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual(
      {
        bindingIds: ['distribution.probe.bike-sharing.merano'],
        global: false,
        reason: 'Host migration',
      },
    )
    const toggle = merano.find(label)
    expect(toggle.attributes('aria-checked')).toBe('false')
    expect(flowCell(merano, 'probe').text()).toContain('Held')
    await toggle.trigger('click')
    await settle(3)
    await dialogOf('Resume probe for bike-sharing.merano?')
      .findAll('button')
      .find((item) => item.text() === 'Resume')!
      .trigger('click')
    await settle(10)
    expect(
      requestsTo('POST', '/orchestrator/bindings/resume')[0]?.body,
    ).toEqual({
      bindingIds: ['distribution.probe.bike-sharing.merano'],
      global: false,
    })
  })

  it('gives a distribution one override however often its flow is paused', async () => {
    const { wrapper } = await open(`${path}?q=merano`, ['pipeline-operator'])
    const merano = row(wrapper, 'bike-sharing.merano')
    const label = pauseSwitch('probe', 'bike-sharing.merano')
    const title = (what: string) => `${what} probe for bike-sharing.merano?`
    await merano.find(label).trigger('click')
    await settle(3)
    await dialogOf(title('Pause')).find('form').trigger('submit')
    await settle(20)
    await merano.find(label).trigger('click')
    await settle(3)
    await dialogOf(title('Resume'))
      .findAll('button')
      .find((item) => item.text() === 'Resume')!
      .trigger('click')
    await settle(20)
    await merano.find(label).trigger('click')
    await settle(3)
    await dialogOf(title('Pause')).find('form').trigger('submit')
    await settle(20)
    expect(requestsTo('POST', /\/bindings\/.*\/override$/)).toHaveLength(1)
    expect(requestsTo('POST', '/orchestrator/bindings/pause')).toHaveLength(2)
  })

  it('leaves a flow held by a rule to the Bindings tab', async () => {
    const { wrapper } = await open(`${path}?q=museums`, ['pipeline-operator'])
    const toggle = row(wrapper, 'museums.pois').find(
      pauseSwitch('content', 'museums.pois'),
    )
    expect(toggle.attributes('aria-checked')).toBe('false')
    expect(toggle.attributes('disabled')).toBeDefined()
    expect(toggle.attributes('title')).toContain('Bindings tab')
  })

  it('starts a dry test run of the flow for the row, pinned to its revision', async () => {
    const { wrapper } = await open(`${path}?q=museums`)
    const museums = row(wrapper, 'museums.pois')
    await button(museums, 'Test run content for museums.pois').trigger('click')
    await settle(8)
    const dialog = new DOMWrapper(
      document.body.querySelector('[data-testid="test-run-dialog"]')!,
    )
    expect(dialogOf('Dry run of content').exists()).toBe(true)
    expect(dialog.find('[data-testid="fixed-target"]').text()).toBe(
      'museums.pois',
    )
    expect(dialog.text()).not.toContain('The YAML in this editor')
    await dialog.find('form').trigger('submit')
    await settle(10)
    const body = requestsTo('POST', '/orchestrator/flow-runs/test')[0]!
      .body as Record<string, unknown>
    expect(body).toMatchObject({
      flow: 'content',
      revision: 6,
      distributionId: 'museums.pois',
      dryRun: true,
    })
    expect(body).not.toHaveProperty('content')
    const result = dialog.find('[data-testid="test-run-result"]')
    expect(result.text()).toContain('Dry run started')
    const links = result.findAll('a').map((link) => link.attributes('href'))
    expect(links[0]).toMatch(
      /^\/catalog\/pipelines\/flows\/content\/edit\?run=0193/,
    )
    expect(links[1]).toMatch(/^\/catalog\/pipelines\/runs\/0193/)
  })

  it('runs the flow for real, overriding a pause only when one holds it', async () => {
    const { wrapper } = await open(`${path}?q=museums`)
    const museums = row(wrapper, 'museums.pois')
    await button(museums, 'Run anyway content for museums.pois').trigger(
      'click',
    )
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[0]?.body).toEqual({
      flow: 'content',
      distributionId: 'museums.pois',
      force: true,
    })
    expect(museums.text()).toContain('Run of content queued for museums.pois.')
  })

  it('leaves out what the role may not do', async () => {
    const { wrapper } = await open(`${path}?q=museums`, ['pipeline-operator'])
    expect(
      wrapper.findAll('button').filter((item) => item.text() === 'Test run'),
    ).toHaveLength(0)
    expect(
      wrapper.findAll('button').filter((item) => item.text().startsWith('Run')),
    ).not.toHaveLength(0)
    cleanup?.()
    const viewer = await open(`${path}?q=museums`, ['pipeline-viewer'])
    expect(
      viewer.wrapper
        .findAll('button')
        .filter((item) => /Run/.test(item.text())),
    ).toHaveLength(0)
  })
})

describe('links between the pages', () => {
  it('links each flow to the distributions it runs for', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows')
    const link = wrapper.find(
      'article[data-flow="content"] [data-testid="flow-distributions"]',
    )
    expect(link.text()).toContain('Distributions (2)')
    expect(link.attributes('href')).toBe(`${path}?flow=content`)
    expect(
      wrapper
        .find(
          'article[data-flow="timeseries"] [data-testid="flow-distributions"]',
        )
        .exists(),
    ).toBe(true)
  })
})
