import type { StoredData } from '@opendatahub/api'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, config, fakeIam } from '../../../test/support.ts'
import {
  carsharingHash,
  carsharingId,
  descriptor,
  storedSettings,
  storeWidgets,
  withOptIn,
} from '../../../test/store.ts'
import StoreWidgetHost from './StoreWidgetHost.vue'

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
  it('is labelled Risky in words, with the reason as its tooltip', async () => {
    const wrapper = await host('on')
    const tag = wrapper.get('[data-risky]')
    expect(tag.text()).toBe('Risky')
    expect(tag.attributes('title')).toContain('sandboxed frame')
  })

  it('runs the widget in a sandboxed frame of the host page, without the same origin', async () => {
    const wrapper = await host('on')
    const frame = wrapper.get('iframe')
    expect(frame.attributes('sandbox')).toBe('allow-scripts')
    expect(frame.attributes('src')).toBe(
      `${storeWidgets.hostUrl}/?parent=${encodeURIComponent(window.location.origin)}`,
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
