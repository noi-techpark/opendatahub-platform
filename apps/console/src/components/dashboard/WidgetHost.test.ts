import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import type { Router } from 'vue-router'
import { createState } from '@opendatahub/auth'
import { appPlugins, catalogAccess, config } from '../../../test/support.ts'
import type { WebcomponentManifest } from '../../dashboard/types.ts'
import { WidgetLoadError } from '../../dashboard/loader.ts'
import WidgetHost from './WidgetHost.vue'

const gated: WebcomponentManifest = {
  source: 'webcomponent',
  id: 'odh-gated',
  tag: 'odh-gated',
  version: '1.0.0',
  delivery: 'packaged',
  scripts: [{ url: '/widgets/odh-gated@1.0.0.js', integrity: 'sha384-x' }],
  title: 'Gated widget',
  description: '',
  category: 'charts',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 2, h: 2 },
  requiredRole: 'opendatahub-catalog:catalog-editor',
  options: { type: 'object', properties: {} },
}

const loadWidget = vi.hoisted(() => vi.fn())

vi.mock('../../dashboard/loader.ts', async (original) => ({
  ...(await original<typeof import('../../dashboard/loader.ts')>()),
  loadWidget,
}))
const withToken: WebcomponentManifest = {
  ...gated,
  id: 'odh-with-token',
  tag: 'odh-with-token',
  requiredRole: undefined,
  token: 'catalog',
}
const withoutToken: WebcomponentManifest = {
  ...withToken,
  id: 'odh-without-token',
  tag: 'odh-without-token',
  token: undefined,
}

vi.mock('../../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../../dashboard/manifests.ts')>()
  return {
    ...real,
    manifestById: (id: string) =>
      [gated, withToken, withoutToken].find((stub) => stub.id === id) ??
      real.manifestById(id),
  }
})

beforeEach(() => {
  loadWidget.mockReset()
  loadWidget.mockReturnValue(new Promise<void>(() => undefined))
})

async function host(type: string, roles: boolean) {
  const wrapper = mount(WidgetHost, {
    props: { widget: { type, options: {} } },
    global: {
      plugins: appPlugins({
        signedIn: true,
        access: roles ? [catalogAccess] : [],
      }),
    },
    attachTo: document.body,
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('WidgetHost', () => {
  it('runs a widget whose role the person holds', async () => {
    const wrapper = await host('odh-gated', true)
    expect(loadWidget).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="access-revoked"]').exists()).toBe(false)
  })

  it('does not load the script of a widget whose role was taken away, and says so with a way to ask', async () => {
    const wrapper = await host('odh-gated', false)
    expect(loadWidget).not.toHaveBeenCalled()
    const revoked = wrapper.get('[data-testid="access-revoked"]')
    expect(revoked.text()).toContain('You no longer have access to this widget')
    expect(revoked.text()).toContain(
      'needs the role opendatahub-catalog:catalog-editor',
    )
    const request = revoked.get('a')
    expect(request.text()).toBe('Request access')
    expect(request.attributes('href')).toMatch(
      /^mailto:help@example\.org\?subject=/,
    )
  })

  it('shows a widget the catalogue no longer lists as unavailable and loads nothing', async () => {
    const wrapper = await host('odh-removed', true)
    expect(loadWidget).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('This widget is no longer available.')
  })

  it('shows a failed load in its own frame and loads again on Try again', async () => {
    loadWidget.mockRejectedValueOnce(new Error('integrity'))
    const wrapper = await host('odh-timeseries-chart', true)
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'This widget could not be loaded',
    )
    await wrapper.get('[role="alert"] button').trigger('click')
    expect(loadWidget).toHaveBeenCalledTimes(2)
  })

  it('says a reload is needed when the file ran without defining its element, and offers no retry', async () => {
    loadWidget.mockRejectedValueOnce(
      new WidgetLoadError('odh-timeseries-chart', 'undefined'),
    )
    const wrapper = await host('odh-timeseries-chart', true)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('Reload the page')
    expect(alert.text()).not.toContain('Try again')
    expect(alert.text()).toContain('cannot run it again')
  })

  it('draws a console widget without loading a script', async () => {
    const wrapper = await host('console.tokens', true)
    expect(loadWidget).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Values are shown only once')
  })
})

class StubElement extends HTMLElement {
  config: Record<string, unknown> = {}
  fetcher?: typeof fetch
}
for (const tag of ['odh-with-token', 'odh-without-token']) {
  if (!customElements.get(tag))
    customElements.define(tag, class extends StubElement {})
}

describe('the token of a trusted element', () => {
  async function element(type: string) {
    document.body.replaceChildren()
    loadWidget.mockImplementation(async (manifest: { tag: string }) =>
      customElements.get(manifest.tag),
    )
    const accessToken = createState('token-1')
    const network = vi.fn<typeof fetch>(async () => new Response('{}'))
    mount(WidgetHost, {
      props: { widget: { type, options: {} } },
      global: {
        plugins: appPlugins({
          signedIn: true,
          accessToken,
          network,
        }),
      },
      attachTo: document.body,
    })
    await flushPromises()
    await flushPromises()
    const placed = document.body.querySelector(type) as StubElement
    const bearerOf = async (url: string) => {
      await placed.fetcher!(url)
      return (network.mock.calls.at(-1)![0] as Request).headers.get(
        'Authorization',
      )
    }
    return { placed, accessToken, bearerOf }
  }

  it("gives an element that declares an API the person's token for that API, and the renewed one after a renewal", async () => {
    const { placed, accessToken, bearerOf } = await element('odh-with-token')
    expect(placed.fetcher).toBeTypeOf('function')
    expect(await bearerOf(`${config.catalogApiUrl}/v1/collections`)).toBe(
      'Bearer token-1',
    )
    accessToken.set('token-2')
    expect(await bearerOf(`${config.catalogApiUrl}/v1/collections`)).toBe(
      'Bearer token-2',
    )
  })

  it('sends the token to the declared API only, never to another host the element calls', async () => {
    const { bearerOf } = await element('odh-with-token')
    expect(
      await bearerOf(`${config.catalogApiUrl}/orchestrator/v1/flows`),
    ).toBeNull()
    expect(
      await bearerOf(`${config.catalogApiUrl}/v1/../orchestrator/v1/flows`),
    ).toBeNull()
    expect(await bearerOf(`${config.iamUrl}/v1/me`)).toBeNull()
    expect(await bearerOf('https://tiles.example/0/0/0.png')).toBeNull()
  })

  it('gives nothing, and places nothing, when the tag is held by another class than the pinned files defined', async () => {
    document.body.replaceChildren()
    class Pinned extends HTMLElement {}
    loadWidget.mockResolvedValue(Pinned)
    const wrapper = mount(WidgetHost, {
      props: { widget: { type: 'odh-with-token', options: {} } },
      global: { plugins: appPlugins({ signedIn: true }) },
      attachTo: document.body,
    })
    await flushPromises()
    await flushPromises()
    expect(document.body.querySelector('odh-with-token')).toBeNull()
    expect(wrapper.get('[role="alert"]').text()).toContain(
      "another script under this widget's name",
    )
    wrapper.unmount()
  })

  it('gives an element that declares no API no token at all', async () => {
    const { placed } = await element('odh-without-token')
    expect(placed.fetcher).toBeUndefined()
  })
})

class StubMap extends HTMLElement {
  config: Record<string, unknown> = {}
  flyTo = vi.fn()
}
if (!customElements.get('odh-map-view')) {
  customElements.define('odh-map-view', StubMap)
}

describe('a map widget in the address of the dashboard', () => {
  const moved = (detail: object) =>
    new CustomEvent('odh-map-state', {
      detail: { bounds: [0, 0, 1, 1], layers: [], ...detail },
    })

  async function dashboard(
    location: string,
    widgets: Array<{ id?: string; options?: Record<string, unknown> }> = [
      { id: 'w-1' },
    ],
  ) {
    document.body.replaceChildren()
    loadWidget.mockImplementation(async (manifest: { tag: string }) =>
      customElements.get(manifest.tag),
    )
    const list = ref(widgets)
    const page = defineComponent({
      render: () =>
        list.value.map((widget) =>
          h(WidgetHost, {
            key: widget.id ?? 'preview',
            linkId: widget.id,
            widget: { type: 'odh-map-view', options: widget.options ?? {} },
          }),
        ),
    })
    const plugins = appPlugins(
      { signedIn: true, access: [catalogAccess] },
      page,
    )
    const router = plugins[0] as Router
    await router.push(location)
    const wrapper = mount(page, {
      global: { plugins },
      attachTo: document.body,
    })
    await flushPromises()
    await flushPromises()
    const maps = [
      ...document.body.querySelectorAll('odh-map-view'),
    ] as StubMap[]
    return { router, wrapper, maps, list }
  }

  it('opens each map on the layers, view and place of the address', async () => {
    const { maps } = await dashboard(
      '/?w-1.layers=a,b&w-1.map=12/46.25/11.5&w-1.sel=a:1&w-1.q=bus&w-2.layers=c',
      [{ id: 'w-1' }, { id: 'w-2' }],
    )
    expect(maps[0]!.config).toMatchObject({
      layers: ['a', 'b'],
      lng: 11.5,
      lat: 46.25,
      zoom: 12,
      selected: 'a:1',
      query: 'bus',
    })
    expect(maps[1]!.config).toMatchObject({
      layers: ['c'],
      selected: '',
      query: '',
    })
    expect(maps[1]!.config).not.toHaveProperty('lng')
  })

  it('reads the catalog as the person: the registration gives the map a fetcher for the catalog API', async () => {
    const { maps } = await dashboard('/')
    const map = maps[0] as StubMap & { fetcher?: typeof fetch }
    expect(map.fetcher).toBeTypeOf('function')
    expect(map.config).toMatchObject({
      apiBase: `${config.catalogApiUrl}/v1`,
    })
  })

  it("keeps the widget's own options where the address says nothing", async () => {
    const { maps } = await dashboard('/', [
      { id: 'w-1', options: { layers: ['x'], zoom: 6 } },
    ])
    expect(maps[0]!.config).toMatchObject({
      layers: ['x'],
      zoom: 6,
      selected: '',
    })
  })

  it("writes what the element reports under the widget's own names, leaving the other parameters", async () => {
    const { router, maps } = await dashboard('/?utm_source=mail', [
      { id: 'w-1', options: { layers: ['x'] } },
      { id: 'w-2' },
    ])
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: ['x'],
        query: '',
      }),
    )
    maps[0]!.dispatchEvent(
      moved({
        center: [11.1, 46.1],
        zoom: 10,
        selected: 'x:7',
        active: ['x', 'y'],
        query: 'bus ',
      }),
    )
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({
        utm_source: 'mail',
        'w-1.layers': 'x,y',
        'w-1.map': '10/46.1/11.1',
        'w-1.sel': 'x:7',
        'w-1.q': 'bus',
      }),
    )
    expect(maps[1]!.config).not.toHaveProperty('layers')
  })

  it('does not write the layers the widget already starts with, nor the first view of the map', async () => {
    const { router, maps } = await dashboard('/', [
      { id: 'w-1', options: { layers: ['x'] } },
    ])
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: ['x'],
        query: '',
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('gives the element back what Back brings: the view by flying, the rest by its options', async () => {
    const { router, maps } = await dashboard(
      '/?w-1.map=12/46.25/11.5&w-1.sel=a:1',
    )
    await router.push('/?w-1.map=9/47/12&w-1.sel=b:2')
    await flushPromises()
    expect(maps[0]!.flyTo).toHaveBeenCalledWith({ center: [12, 47], zoom: 9 })
    expect(maps[0]!.config).toMatchObject({ selected: 'b:2' })
    await router.push('/')
    await flushPromises()
    expect(maps[0]!.config).toMatchObject({ selected: '' })
  })

  it('leaves the address alone for a widget shown as a preview', async () => {
    const { router, maps } = await dashboard('/?w-1.layers=a', [{}])
    expect(maps[0]!.config).not.toHaveProperty('selected')
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: 'a:1',
        active: ['a'],
        query: 'bus',
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(router.currentRoute.value.query).toEqual({ 'w-1.layers': 'a' })
  })

  it('drops a place the map did not find by replacing the entry, so Back is not trapped', async () => {
    const { router, maps } = await dashboard('/?w-1.sel=a:1')
    const push = vi.spyOn(router, 'push')
    const replace = vi.spyOn(router, 'replace')
    maps[0]!.dispatchEvent(
      new CustomEvent('odh-widget-error', {
        detail: { code: 'selection-not-found', message: 'a:1' },
      }),
    )
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: [],
        query: '',
      }),
    )
    await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({}))
    expect(replace).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it("does not take the person's own close of the details for Back", async () => {
    const { maps } = await dashboard('/')
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: 'a:1',
        active: [],
        query: '',
      }),
    )
    await flushPromises()
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: [],
        query: '',
      }),
    )
    await flushPromises()
    expect(maps[0]!.flyTo).not.toHaveBeenCalled()
  })

  it('keeps the view of the address when the widget is replaced by a copy with the same options (Customise, Save, Cancel)', async () => {
    const { router, maps, list } = await dashboard(
      '/?w-1.map=12/46.25/11.5&w-1.layers=a',
      [{ id: 'w-1', options: { lng: 11, lat: 46, zoom: 8, layers: ['x'] } }],
    )
    list.value = JSON.parse(JSON.stringify(list.value))
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(router.currentRoute.value.query).toEqual({
      'w-1.map': '12/46.25/11.5',
      'w-1.layers': 'a',
    })
    expect(maps[0]!.config).toMatchObject({ lng: 11.5, lat: 46.25, zoom: 12 })
    expect(maps[0]!.flyTo).not.toHaveBeenCalled()
  })

  it("lets the widget's own view go when its options really change", async () => {
    const { router, list } = await dashboard('/?w-1.map=12/46.25/11.5', [
      { id: 'w-1', options: { lng: 11, lat: 46, zoom: 8 } },
    ])
    list.value = [{ id: 'w-1', options: { lng: 10, lat: 46, zoom: 8 } }]
    await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({}))
  })

  it('does not write a search the address could not read back, nor erase it', async () => {
    const { router, maps } = await dashboard('/?w-1.q=bus')
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: [],
        query: 'q'.repeat(81),
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(router.currentRoute.value.query).toEqual({ 'w-1.q': 'bus' })
    expect(maps[0]!.config).toMatchObject({ query: 'bus' })
  })

  it('does not throw, and writes nothing of the rail, for an element that reports no rail, search or flyTo', async () => {
    const { router, maps } = await dashboard('/?w-1.map=12/46.25/11.5')
    ;(maps[0] as { flyTo?: unknown }).flyTo = undefined
    maps[0]!.dispatchEvent(
      moved({ center: [11, 46], zoom: 9, selected: 'a:1' }),
    )
    await router.push('/?w-1.map=9/47/12')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(router.currentRoute.value.query).toEqual({ 'w-1.map': '9/47/12' })
  })

  it("takes the map's start view from the ready event as the baseline, so the first state writes nothing", async () => {
    const { router, maps } = await dashboard('/')
    maps[0]!.dispatchEvent(
      new CustomEvent('odh-widget-ready', {
        detail: { center: [11.35, 46.5], zoom: 8 },
      }),
    )
    maps[0]!.dispatchEvent(
      moved({
        center: [11.35, 46.5],
        zoom: 8,
        selected: undefined,
        active: [],
        query: '',
      }),
    )
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(router.currentRoute.value.query).toEqual({})
    maps[0]!.dispatchEvent(
      moved({
        center: [11.5, 46.5],
        zoom: 9,
        selected: undefined,
        active: [],
        query: '',
      }),
    )
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toHaveProperty('w-1.map'),
    )
  })

  it('says when the address would grow too long, and stops writing', async () => {
    const { router, maps, wrapper } = await dashboard('/')
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: [],
        query: '',
      }),
    )
    maps[0]!.dispatchEvent(
      moved({
        center: [11, 46],
        zoom: 9,
        selected: undefined,
        active: Array.from({ length: 90 }, (_, i) => `${'x'.repeat(100)}${i}`),
        query: '',
      }),
    )
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('The address would grow too long'),
    )
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('keeps the element as the person set it when the address would grow too long', async () => {
    const { maps, wrapper } = await dashboard('/')
    const state = (over: object) =>
      moved({
        center: [11, 46],
        zoom: 9,
        selected: 'a:1',
        query: 'bus',
        ...over,
      })
    maps[0]!.dispatchEvent(state({ active: [] }))
    await flushPromises()
    maps[0]!.dispatchEvent(
      state({
        active: Array.from({ length: 90 }, (_, i) => `${'x'.repeat(100)}${i}`),
      }),
    )
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('The address would grow too long'),
    )
    expect(maps[0]!.config).toMatchObject({
      selected: 'a:1',
      query: 'bus',
      layers: expect.arrayContaining([`${'x'.repeat(100)}0`]),
    })
  })
})
