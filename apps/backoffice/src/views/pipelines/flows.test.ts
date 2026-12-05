import { DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { engine } from '../../composables/use-engine.ts'
import { server } from '../../../test/mocks/server.ts'
import { enterText } from '@opendatahub/catalog-ui/testing/search-select'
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

async function open(path: string, roles?: Role[], wait = 10) {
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

function card(wrapper: VueWrapper, flow: string) {
  const found = wrapper.find(`article[data-flow="${flow}"]`)
  if (!found.exists()) throw new Error(`No card for ${flow}`)
  return found
}

function toggleOf(wrapper: Scope, name: string) {
  return wrapper.find(`button[role="switch"][aria-label="${name} active"]`)
}

function dialogOf(title: string) {
  const found = [...document.body.querySelectorAll('[role="dialog"]')].find(
    (item) => item.querySelector('h2')?.textContent?.trim() === title,
  )
  if (!found) throw new Error(`No dialog ${title}`)
  return new DOMWrapper(found)
}

async function submit(dialog: DOMWrapper<Element>) {
  await dialog.find('form').trigger('submit')
}

async function press(dialog: DOMWrapper<Element>, label: string) {
  const found = dialog.findAll('button').find((item) => item.text() === label)
  if (!found) throw new Error(`No button ${label}`)
  await found.trigger('click')
}

function chip(wrapper: VueWrapper, label: string) {
  const found = wrapper
    .findAll('button[aria-pressed]')
    .find((item) => item.text().startsWith(label))
  if (!found) throw new Error(`No chip ${label}`)
  return found
}

const flowNames = (wrapper: VueWrapper) =>
  wrapper.findAll('article').map((item) => item.attributes('data-flow'))

describe('pipelines navigation', () => {
  it('opens the flows when no tab is named', async () => {
    const { router } = await open('/catalog/pipelines')
    expect(router.currentRoute.value.fullPath).toBe('/catalog/pipelines/flows')
  })
})

describe('flows list', () => {
  it('shows each flow with its trigger in words and its last run', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows')
    expect(wrapper.find('h1').text()).toBe('Flows')
    expect(wrapper.findAll('article')).toHaveLength(4)
    const content = card(wrapper, 'content')
    expect(content.text()).toContain('Crawl a content API endpoint')
    expect(content.text()).toContain('Per distribution')
    expect(content.text()).toContain(
      'Every day, for every distribution (Content',
    )
    expect(content.text()).toContain('r8 stored, not active')
    expect(content.text()).toMatch(/Failed|Succeeded|Running/)
    expect(content.find('a[href^="/catalog/pipelines/runs/"]').exists()).toBe(
      true,
    )
    const timeseries = card(wrapper, 'timeseries')
    expect(timeseries.text()).toContain('Every hour, for every')
    expect(timeseries.text()).toContain('After content runs')
    expect(card(wrapper, 'gbfs').text()).toContain('Runs only when started')
  })

  describe('an inactive flow', () => {
    async function switchOff(flow: string) {
      await engine.POST('/orchestrator/flows/{flow}/deactivate', {
        params: { path: { flow } },
        body: { message: 'Source moving' },
      })
    }

    it('says plainly that nothing runs and how to change that', async () => {
      await switchOff('gbfs')
      const { wrapper } = await open('/catalog/pipelines/flows')
      const gbfs = card(wrapper, 'gbfs')
      expect(gbfs.text()).toContain('Inactive')
      expect(gbfs.find('[data-testid="inactive-note"]').text()).toContain(
        'Nothing runs for this flow until a revision is activated.',
      )
      expect(
        gbfs.find('[data-testid="inactive-note"] a').attributes('href'),
      ).toBe('/catalog/pipelines/flows/gbfs')
      expect(
        gbfs.find('button[aria-label="Run gbfs now"]').attributes('disabled'),
      ).toBeDefined()
      expect(
        card(wrapper, 'probe').find('[data-testid="inactive-note"]').exists(),
      ).toBe(false)
    })

    it('can be listed on its own, with the number of them', async () => {
      await switchOff('gbfs')
      await switchOff('timeseries')
      const { wrapper, router } = await open('/catalog/pipelines/flows')
      expect(wrapper.text()).toContain('Inactive only (2)')
      await chip(wrapper, 'Inactive only').trigger('click')
      await settle(3)
      expect(router.currentRoute.value.query.inactive).toBe('1')
      expect(flowNames(wrapper)).toEqual(['gbfs', 'timeseries'])
    })
  })

  it('opens the flow page and offers the trigger', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows')
    const content = card(wrapper, 'content')
    expect(
      content.find('a[aria-label="Open content"]').attributes('href'),
    ).toBe('/catalog/pipelines/flows/content')
    expect(
      content.find('a[href="/catalog/pipelines/bindings?flow=content"]').text(),
    ).toContain('Edit trigger')
  })

  it('pauses every binding of a flow with one reason after a confirmation', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    const toggle = toggleOf(card(wrapper, 'probe'), 'probe')
    expect(toggle.attributes('aria-checked')).toBe('true')
    await toggle.trigger('click')
    await settle(3)
    const dialog = dialogOf('Pause probe?')
    await dialog.find('textarea').setValue('Upstream outage')
    await submit(dialog)
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual(
      {
        bindingIds: [
          'rule.probe.any.any',
          'distribution.probe.sta-public-transport.netex',
        ],
        global: false,
        reason: 'Upstream outage',
      },
    )
    expect(
      toggleOf(card(wrapper, 'probe'), 'probe').attributes('aria-checked'),
    ).toBe('false')
  })

  it('resumes a paused flow after a confirmation', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    await toggleOf(card(wrapper, 'probe'), 'probe').trigger('click')
    await settle(3)
    await submit(dialogOf('Pause probe?'))
    await settle(8)
    await toggleOf(card(wrapper, 'probe'), 'probe').trigger('click')
    await settle(3)
    await press(dialogOf('Resume probe?'), 'Resume')
    await settle(8)
    expect(
      requestsTo('POST', '/orchestrator/bindings/resume')[0]?.body,
    ).toEqual({
      bindingIds: [
        'rule.probe.any.any',
        'distribution.probe.sta-public-transport.netex',
      ],
      global: false,
    })
    expect(
      toggleOf(card(wrapper, 'probe'), 'probe').attributes('aria-checked'),
    ).toBe('true')
  })

  it('shows a flow with some of its bindings paused as partly paused', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows')
    const toggle = toggleOf(card(wrapper, 'content'), 'content')
    expect(toggle.attributes('aria-checked')).toBe('mixed')
    expect(card(wrapper, 'content').text()).toContain('Partly paused')
    expect(toggle.attributes('title')).toContain('Paused by bob')
  })

  it('has nothing to pause on a flow without bindings', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    const toggle = toggleOf(card(wrapper, 'gbfs'), 'gbfs')
    expect(toggle.attributes('disabled')).toBeDefined()
    expect(toggle.attributes('title')).toContain('no binding')
  })

  it('shows a viewer the state and disables every control', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-viewer',
    ])
    const content = card(wrapper, 'content')
    expect(toggleOf(content, 'content').attributes('disabled')).toBeDefined()
    expect(content.find('button[aria-label="Run content now"]').exists()).toBe(
      false,
    )
    expect(
      wrapper.find('a[href="/catalog/pipelines/flows/new"]').exists(),
    ).toBe(false)
    expect(content.text()).toContain('Show trigger')
  })

  it('filters by name and by paused state, in the query', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    const search = wrapper.find('input[type="search"], input[type="text"]')
    await search.setValue('prob')
    expect(wrapper.findAll('article')).toHaveLength(1)
    await afterDebounce()
    await settle(4)
    expect(router.currentRoute.value.query.q).toBe('prob')
    expect(wrapper.findAll('article')).toHaveLength(1)
    await search.setValue('')
    await settle(4)
    await toggleOf(card(wrapper, 'probe'), 'probe').trigger('click')
    await settle(3)
    await submit(dialogOf('Pause probe?'))
    await settle(8)
    await chip(wrapper, 'Paused only').trigger('click')
    await settle(4)
    expect(router.currentRoute.value.query.paused).toBe('1')
    expect(flowNames(wrapper)).toEqual(['content', 'probe'])
  })

  it('lets an operator resume a pause from the banner', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    expect(wrapper.text()).toContain(
      'content · Every distribution (Content, Static) is paused',
    )
    await wrapper
      .find('button[aria-label="Resume the paused binding of content"]')
      .trigger('click')
    await settle(3)
    await press(dialogOf('Resume the paused binding of content?'), 'Resume')
    await settle(8)
    expect(
      requestsTo('POST', '/orchestrator/bindings/resume')[0]?.body,
    ).toEqual({
      bindingIds: ['rule.content.opendatahub-content.static'],
      global: false,
    })
    expect(wrapper.text()).not.toContain('is paused since')
  })

  it('pauses everything from the header switch', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    await toggleOf(wrapper, 'All pipelines').trigger('click')
    await settle(3)
    await submit(dialogOf('Pause all pipelines?'))
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual(
      { global: true },
    )
  })

  it('says so when no flow matches or none is stored', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/flows?q=nothing-like-this',
    )
    expect(wrapper.text()).toContain('No flow matches these filters.')
    cleanup?.()
    server.use(http.get('*/orchestrator/flows', () => HttpResponse.json([])))
    const empty = await open('/catalog/pipelines/flows')
    expect(empty.wrapper.text()).toContain('No flow is stored yet.')
  })
})

describe('run a flow from the list', () => {
  async function openRun(wrapper: VueWrapper) {
    await card(wrapper, 'content')
      .find('button[aria-label="Run content now"]')
      .trigger('click')
    await settle(3)
    return dialogOf('Run content')
  }

  it('asks for the target and runs it', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    const dialog = await openRun(wrapper)
    await submit(dialog)
    await settle(2)
    expect(dialog.find('[role="alert"]').text()).toContain(
      'Enter the distribution',
    )
    await enterText(
      dialog.get('input[role="combobox"]'),
      'sta-public-transport.siri-et',
    )
    await submit(dialog)
    await settle(8)
    expect(requestsTo('POST', '/orchestrator/flow-runs')[0]?.body).toEqual({
      flow: 'content',
      distributionId: 'sta-public-transport.siri-et',
      force: false,
    })
    expect(wrapper.text()).toContain('Run of content queued.')
  })

  it('offers the override only after the engine says a pause holds the run', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows', [
      'pipeline-operator',
    ])
    const dialog = await openRun(wrapper)
    await enterText(dialog.get('input[role="combobox"]'), 'museums.pois')
    await submit(dialog)
    await settle(8)
    expect(dialog.text()).toContain(
      'Held by the pause on Every distribution (Content, Static)',
    )
    expect(
      dialog
        .findAll('button')
        .some((item) => item.text() === 'Run despite the pause'),
    ).toBe(true)
    await submit(dialog)
    await settle(8)
    const posts = requestsTo('POST', '/orchestrator/flow-runs')
    expect(
      posts.map((item) => (item.body as { force: boolean }).force),
    ).toEqual([false, true])
  })
})
