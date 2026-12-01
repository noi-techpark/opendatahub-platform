import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, config } from '../../../test/support.ts'
import {
  carsharingHash,
  carsharingId,
  descriptor,
  storeWidgets,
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

async function host(
  on: boolean,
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
        config: on ? { ...config, storeWidgets } : config,
      }),
    },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('StoreWidgetHost', () => {
  it('is labelled Risky in words, with the reason as its tooltip', async () => {
    const wrapper = await host(true)
    const tag = wrapper.get('[data-risky]')
    expect(tag.text()).toBe('Risky')
    expect(tag.attributes('title')).toContain('sandboxed frame')
  })

  it('runs the widget in a sandboxed frame of the host page, without the same origin', async () => {
    const wrapper = await host(true)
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
    const wrapper = await host(false)
    expect(wrapper.find('[data-testid="store-widget-off"]').text()).toContain(
      'Store widgets are switched off',
    )
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('does not run a version whose file changed since it was confirmed', async () => {
    const wrapper = await host(true, {
      options: {},
      store: { ...store, integrity: [`sha384-${'Y'.repeat(64)}`] },
    })
    expect(wrapper.text()).toContain('This widget changed in the store')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('says why the store could not be read, and tries again', async () => {
    fetcher.mockResolvedValueOnce(Response.json({}, { status: 503 }))
    const wrapper = await host(true, {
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
