import type { StoredData } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createState } from '@opendatahub/auth'
import { appPlugins, config, fakeIam } from '../../../test/support.ts'
import {
  carsharingFrameOrigin,
  carsharingHash,
  carsharingId,
  descriptor,
  storedSettings,
  storeWidgets,
  withOptIn,
} from '../../../test/store.ts'
import StoreWidgetHost from './StoreWidgetHost.vue'

const loadStoreScripts = vi.hoisted(() => vi.fn())
vi.mock('../../dashboard/loader.ts', async (original) => ({
  ...(await original<typeof import('../../dashboard/loader.ts')>()),
  loadStoreScripts,
}))

const store = {
  id: carsharingId,
  version: 'c577cd12',
  tag: 'carsharing-widget',
  integrity: [carsharingHash],
  title: 'Carsharing',
}

let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetcher = vi.fn(async () => Response.json(descriptor()))
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

/** `on`: the switch is on and the person opted in; `opted-out`: only the switch is on. */
async function host(
  gate: 'on' | 'opted-out' | 'off',
  widget: { options: Record<string, unknown>; store: typeof store } = {
    options: { language: 'de' },
    store,
  },
) {
  const wrapper = mount(StoreWidgetHost, {
    props: { widget },
    global: {
      plugins: appPlugins({
        signedIn: true,
        config: gate === 'off' ? config : { ...config, storeWidgets },
        iam: fakeIam({ getData: withOptIn(gate === 'on') }),
      }),
    },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('StoreWidgetHost', () => {
  it('leaves the name and the risk to the card around it: no strip of its own', async () => {
    const wrapper = await host('on')
    expect(wrapper.find('[data-risky]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Carsharing')
  })

  it('runs the widget in a sandboxed frame of the host page, on its own origin', async () => {
    const wrapper = await host('on')
    const frame = wrapper.get('iframe')
    expect(frame.attributes('sandbox')).toBe('allow-scripts allow-same-origin')
    expect(frame.attributes('src')).toBe(
      `${carsharingFrameOrigin}/widget-host/?parent=${encodeURIComponent(window.location.origin)}`,
    )
    expect(frame.attributes('title')).toBe(
      'Carsharing, a widget from the webcomponent store',
    )
  })

  it('shows a disabled widget and loads nothing while store widgets are off', async () => {
    const wrapper = await host('off')
    expect(wrapper.find('[data-testid="store-gate-notice"]').text()).toContain(
      'Store widgets are switched off',
    )
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('shows a disabled widget, loads nothing and points to the Danger zone while the person has not opted in', async () => {
    const wrapper = await host('opted-out')
    const off = wrapper.get('[data-testid="store-gate-notice"]')
    expect(off.text()).toContain('Store widgets are off for your account')
    expect(off.get('a').attributes('href')).toBe('/profile#danger-zone')
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('loads nothing while the opt-in is read, and runs the widget once it says on', async () => {
    let answer!: (value: StoredData) => void
    const wrapper = mount(StoreWidgetHost, {
      props: { widget: { options: {}, store } },
      global: {
        plugins: appPlugins({
          signedIn: true,
          config: { ...config, storeWidgets },
          iam: fakeIam({
            getData: vi.fn(
              () =>
                new Promise<StoredData | undefined>(
                  (resolve) => (answer = resolve),
                ),
            ),
          }),
        }),
      },
      attachTo: document.body,
    })
    await flushPromises()
    expect(
      wrapper.get('[data-testid="store-gate-notice"]').attributes('data-state'),
    ).toBe('checking')
    expect(fetcher).not.toHaveBeenCalled()
    answer(storedSettings(true))
    await flushPromises()
    expect(wrapper.find('[data-testid="store-gate-notice"]').exists()).toBe(
      false,
    )
    expect(wrapper.find('iframe').exists()).toBe(true)
  })

  it('does not run a version whose file changed since it was confirmed', async () => {
    const wrapper = await host('on', {
      options: {},
      store: { ...store, integrity: [`sha384-${'Y'.repeat(64)}`] },
    })
    expect(wrapper.text()).toContain('This widget changed in the store')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('shows a blocked widget disabled with the reason, without a retry, and reads nothing', async () => {
    const wrapper = mount(StoreWidgetHost, {
      props: { widget: { options: {}, store } },
      global: {
        plugins: appPlugins({
          signedIn: true,
          config: {
            ...config,
            storeWidgets: {
              ...storeWidgets,
              blocked: [{ id: carsharingId, reason: 'Abused its frame.' }],
            },
          },
          iam: fakeIam({ getData: withOptIn(true) }),
        }),
      },
      attachTo: document.body,
    })
    await flushPromises()
    const blocked = wrapper.get('[data-testid="store-blocked"]')
    expect(blocked.text()).toContain('This widget is blocked')
    expect(blocked.text()).toContain('Reason given: Abused its frame.')
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('says why the store could not be read, and tries again', async () => {
    fetcher.mockResolvedValueOnce(Response.json({}, { status: 503 }))
    const wrapper = await host('on', {
      options: {},
      store: { ...store, version: 'other1' },
    })
    expect(wrapper.text()).toContain('could not be reached')
    fetcher.mockResolvedValueOnce(
      Response.json(descriptor({ versionTag: 'other1' })),
    )
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(true)
  })
})

describe("an untrusted store widget and the person's token", () => {
  const secret = 'the-persons-access-token'

  async function untrusted(isolation: 'frame' | 'dom') {
    const wrapper = mount(StoreWidgetHost, {
      props: { widget: { options: { language: 'de' }, store } },
      global: {
        plugins: appPlugins({
          signedIn: true,
          accessToken: createState(secret),
          config: { ...config, storeWidgets: { ...storeWidgets, isolation } },
          iam: fakeIam({ getData: withOptIn(true) }),
        }),
      },
      attachTo: document.body,
    })
    await flushPromises()
    return wrapper
  }

  it('never sends it into the sandboxed frame', async () => {
    const wrapper = await untrusted('frame')
    const iframe = wrapper.get('iframe').element as HTMLIFrameElement
    const posted = vi.spyOn(iframe.contentWindow!, 'postMessage')
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'opendatahub-widget-host', type: 'ready' },
        source: iframe.contentWindow,
        origin: carsharingFrameOrigin,
      }),
    )
    await flushPromises()
    await wrapper.setProps({
      widget: { options: { language: 'it' }, store },
    })
    await flushPromises()
    expect(posted).toHaveBeenCalled()
    const sent = JSON.stringify(posted.mock.calls)
    expect(sent).not.toContain(secret)
    expect(sent).not.toMatch(/token|fetcher|authorization/i)
  })

  it('gives the element no fetcher even when it runs in the page', async () => {
    loadStoreScripts.mockImplementation(async (tag: string) => {
      if (!customElements.get(tag))
        customElements.define(tag, class extends HTMLElement {})
    })
    const wrapper = await untrusted('dom')
    await flushPromises()
    const element = wrapper.element.querySelector('carsharing-widget')!
    expect(element).not.toBeNull()
    expect('fetcher' in element).toBe(false)
    expect(element.getAttributeNames().join(' ')).not.toMatch(/token/i)
  })
})
