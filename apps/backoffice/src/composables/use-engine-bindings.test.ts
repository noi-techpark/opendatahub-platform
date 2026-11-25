import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { server } from '../../test/mocks/server.ts'
import { settle } from '../../test/support.ts'
import type { Binding } from './engine-types.ts'
import { session } from '../session.ts'
import {
  engineOrigin,
  useBindings,
  useDeleteBinding,
  useDistributionFlows,
  useFlowRevision,
  useOverrideBinding,
  usePauseBindings,
  useResumeBindings,
  useRevisionDiff,
  useRevisions,
  useSaveBinding,
  useSetBindingSchedule,
} from './use-engine.ts'

interface Seen {
  method: string
  path: string
  search: URLSearchParams
  body?: unknown
}

const seen: Seen[] = []
let unmount: (() => void) | undefined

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
  return { value, client }
}

const requests = (method: string, path: string | RegExp) =>
  seen.filter(
    (item) =>
      item.method === method &&
      (typeof path === 'string' ? item.path === path : path.test(item.path)),
  )

describe('reads', () => {
  it('sends only the filters that are set', async () => {
    const filter = ref({ flow: 'content', scope: 'rule' as const })
    const { value } = inSetup(() => useBindings(filter))
    await settle()
    const first = requests('GET', '/orchestrator/bindings')[0]!
    expect(first.search.get('flow')).toBe('content')
    expect(first.search.get('scope')).toBe('rule')
    expect(first.search.has('distributionId')).toBe(false)
    expect(value.data.value?.every((item) => item.scope === 'rule')).toBe(true)
  })

  it('does not ask for a distribution that is not named', async () => {
    const id = ref('')
    inSetup(() => useDistributionFlows(id))
    await settle(3)
    expect(requests('GET', /distributions/)).toHaveLength(0)
    id.value = 'museums.pois'
    await settle()
    expect(requests('GET', /distributions/)).toHaveLength(1)
  })

  it('reads the active revision of a flow, or a given one', async () => {
    const revision: Ref<number | undefined> = ref(undefined)
    const { value } = inSetup(() => useFlowRevision('content', revision))
    await settle()
    expect(requests('GET', '/orchestrator/flows/content')).toHaveLength(1)
    expect(value.data.value?.revision).toBe(7)
    revision.value = 6
    await settle()
    expect(
      requests('GET', '/orchestrator/flows/content/revisions/6'),
    ).toHaveLength(1)
    expect(value.data.value?.revision).toBe(6)
  })

  it('does not read a revision while disabled', async () => {
    inSetup(() => useFlowRevision('content', undefined, false))
    await settle(3)
    expect(requests('GET', /flows/)).toHaveLength(0)
  })

  it('pages the revisions of a flow and of a script', async () => {
    const flow = inSetup(() => useRevisions('flows', 'content'))
    const script = inSetup(() => useRevisions('scripts', 'content.geometry'))
    await settle()
    const asked = requests('GET', '/orchestrator/flows/content/revisions')[0]
    expect(asked?.search.get('pagesize')).toBe('20')
    expect(asked?.search.get('pagenumber')).toBe('1')
    expect(asked?.search.has('limit')).toBe(false)
    expect(
      requests('GET', '/orchestrator/scripts/content.geometry/revisions'),
    ).toHaveLength(1)
    expect(flow.value.data.value?.pages[0]?.items[0]?.revision).toBe(8)
    expect(script.value.data.value?.pages[0]?.items[0]?.revision).toBe(4)
  })

  it('diffs against the parent unless told otherwise', async () => {
    const against: Ref<number | undefined> = ref(undefined)
    const { value } = inSetup(() =>
      useRevisionDiff('flows', 'content', 8, against),
    )
    await settle()
    expect(
      requests(
        'GET',
        '/orchestrator/flows/content/revisions/8/diff',
      )[0]?.search.has('against'),
    ).toBe(false)
    expect(value.data.value?.from).toBe(7)
    against.value = 6
    await settle()
    expect(value.data.value?.from).toBe(6)
  })

  it('does not diff without a revision', async () => {
    inSetup(() =>
      useRevisionDiff('scripts', 'content.geometry', undefined, undefined),
    )
    await settle(3)
    expect(requests('GET', /diff/)).toHaveLength(0)
  })

  it('filters the bindings by what the engine can narrow', async () => {
    inSetup(() =>
      useBindings({
        flow: 'probe',
        scope: 'rule',
        paused: false,
        lastStatus: 'failed',
      }),
    )
    await settle()
    const request = requests('GET', '/orchestrator/bindings')[0]!
    expect(request.search.get('flow')).toBe('probe')
    expect(request.search.get('scope')).toBe('rule')
    expect(request.search.get('paused')).toBe('false')
    expect(request.search.get('lastStatus')).toBe('failed')
  })

  it('leaves the filters out when none is asked for', async () => {
    inSetup(() => useBindings({}))
    await settle()
    const request = requests('GET', '/orchestrator/bindings')[0]!
    expect([...request.search.keys()]).toEqual([])
  })
})

describe('writes', () => {
  it('creates a binding without one to replace', async () => {
    const { value } = inSetup(() => useSaveBinding())
    const saved = await value.mutateAsync({
      binding: {
        scope: 'rule',
        flow: 'probe',
        match: { nature: 'archive' },
        params: {},
        schedule: null,
        enabled: true,
      },
    })
    expect(saved.id).toBe('rule.probe.any.archive')
    expect(requests('POST', '/orchestrator/bindings')).toHaveLength(1)
  })

  it('replaces the binding it was given', async () => {
    const response = await session.fetch(
      `${engineOrigin}/orchestrator/bindings/rule.probe.any.any`,
    )
    const existing = (await response.json()) as Binding
    const { value } = inSetup(() => useSaveBinding())
    const saved = await value.mutateAsync({
      existing,
      binding: {
        scope: 'rule',
        flow: 'probe',
        match: {},
        params: {},
        schedule: { everySeconds: 900 },
        enabled: false,
        version: existing.version,
      },
    })
    expect(saved.enabled).toBe(false)
    expect(saved.version).toBe(existing.version + 1)
    expect(
      requests('PUT', '/orchestrator/bindings/rule.probe.any.any'),
    ).toHaveLength(1)
  })

  it('refreshes the resolved flows when a binding changes', async () => {
    const { value } = inSetup(() => ({
      save: useSaveBinding(),
      flows: useDistributionFlows('museums.pois'),
    }))
    await settle()
    const path = /distributions\/museums.pois\/flows/
    const before = requests('GET', path).length
    await value.save.mutateAsync({
      binding: {
        scope: 'rule',
        flow: 'probe',
        match: { nature: 'archive' },
        params: {},
        schedule: null,
        enabled: true,
      },
    })
    await settle()
    expect(requests('GET', path).length).toBe(before + 1)
  })

  it('deletes a binding and sets only a schedule', async () => {
    const remove = inSetup(() => useDeleteBinding())
    await remove.value.mutateAsync(
      'distribution.probe.sta-public-transport.netex',
    )
    expect(
      requests(
        'DELETE',
        '/orchestrator/bindings/distribution.probe.sta-public-transport.netex',
      ),
    ).toHaveLength(1)
  })

  it('sends the version the schedule was read at', async () => {
    const { value } = inSetup(() => useSetBindingSchedule())
    const binding = {
      id: 'rule.probe.any.any',
      version: 1,
    } as Parameters<typeof value.mutateAsync>[0]['binding']
    await value.mutateAsync({ binding, schedule: null })
    expect(
      requests('PUT', '/orchestrator/bindings/rule.probe.any.any/schedule')[0]
        ?.body,
    ).toEqual({ schedule: null, version: 1 })
  })

  it('pauses bindings and the engine in one request, leaving out an empty reason', async () => {
    const pause = inSetup(() => usePauseBindings())
    await pause.value.mutateAsync({
      bindingIds: ['rule.probe.any.any'],
      global: true,
      reason: '',
    })
    expect(requests('POST', '/orchestrator/bindings/pause')[0]?.body).toEqual({
      bindingIds: ['rule.probe.any.any'],
      global: true,
    })
    const resume = inSetup(() => useResumeBindings())
    await resume.value.mutateAsync({ bindingIds: ['rule.probe.any.any'] })
    expect(requests('POST', '/orchestrator/bindings/resume')[0]?.body).toEqual({
      bindingIds: ['rule.probe.any.any'],
      global: false,
    })
  })

  it('creates the override of a binding for one distribution', async () => {
    const { value } = inSetup(() => useOverrideBinding())
    const created = await value.mutateAsync({
      bindingId: 'rule.content.opendatahub-content.static',
      distributionId: 'activities-and-pois.pois',
    })
    expect(created.id).toBe('distribution.content.activities-and-pois.pois')
    expect(
      requests(
        'POST',
        '/orchestrator/bindings/rule.content.opendatahub-content.static/override',
      )[0]?.body,
    ).toEqual({ distributionId: 'activities-and-pois.pois' })
  })
})
