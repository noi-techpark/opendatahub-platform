import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins } from '../../../test/support.ts'
import {
  carsharingFrameOrigin,
  carsharingHash,
  carsharingId,
  storeWidgets,
} from '../../../test/store.ts'
import StoreWidgetFrame from './StoreWidgetFrame.vue'

const source = 'opendatahub-widget-host'

let opened: ReturnType<typeof vi.fn>
beforeEach(() => {
  opened = vi.fn()
  vi.stubGlobal('open', opened)
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

// happy-dom loads the frame's first document itself; the count proves it did so once.
const loadCounts = new WeakMap<HTMLIFrameElement, number>()
const loads = (iframe: HTMLIFrameElement) => loadCounts.get(iframe) ?? 0
const countLoads = (iframe: HTMLIFrameElement) =>
  iframe.addEventListener('load', () =>
    loadCounts.set(iframe, loads(iframe) + 1),
  )

/** A frame on the test host, an origin per component, or on `hostUrl`, which all components share. */
async function frame(hostUrl = storeWidgets.hostUrl) {
  const origin = hostUrl.includes('*.') ? carsharingFrameOrigin : 'null'
  const wrapper = mount(StoreWidgetFrame, {
    props: {
      hostUrl,
      componentId: carsharingId,
      tag: 'carsharing-widget',
      scripts: [
        {
          url: 'https://cdn.example/carsharing.js',
          integrity: carsharingHash,
          module: true,
        },
      ],
      attributes: { language: 'de' },
      lang: 'en',
      title: 'Carsharing',
    },
    global: { plugins: appPlugins({ signedIn: true }) },
    attachTo: document.body,
  })
  const iframe = wrapper.get('iframe').element as HTMLIFrameElement
  countLoads(iframe)
  const framed = iframe.contentWindow!
  const posted = vi.spyOn(framed, 'postMessage')
  // The frame's first document, the host page, has loaded.
  await vi.waitFor(() => expect(loads(iframe)).toBe(1))
  const fromFrame = async (
    data: unknown,
    from: unknown = framed,
    sender = origin,
  ) => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        source: from as Window,
        origin: sender,
      }),
    )
    await flushPromises()
  }
  await fromFrame({ source, type: 'ready' })
  const mountMessage = posted.mock.calls[0]?.[0] as { nonce: string }
  return { wrapper, iframe, posted, fromFrame, nonce: mountMessage.nonce }
}

const question = () => document.querySelector('[data-testid="store-open"]')
const answer = async (name: string) => {
  ;[...question()!.querySelectorAll('button')]
    .find((button) => button.textContent?.trim() === name)!
    .click()
  await flushPromises()
}

describe('StoreWidgetFrame', () => {
  it('answers ready with the widget and a nonce of its own, and only once', async () => {
    const { posted, fromFrame, nonce } = await frame()
    expect(posted.mock.calls[0]![0]).toMatchObject({
      source: 'opendatahub-console',
      type: 'mount',
      tag: 'carsharing-widget',
      attributes: { language: 'de' },
    })
    expect(nonce).toMatch(/^[0-9a-f-]{36}$/)
    await fromFrame({ source, type: 'ready' })
    expect(posted).toHaveBeenCalledTimes(1)
  })

  it('refuses the messages of another window', async () => {
    const { wrapper, fromFrame, nonce } = await frame()
    await fromFrame({ source, type: 'error', nonce, reason: 'load' }, window)
    await fromFrame(
      { source, type: 'open', nonce, url: 'https://a.example' },
      {},
    )
    expect(wrapper.emitted('failed')).toBeUndefined()
    expect(question()).toBeNull()
  })

  it('refuses a message without the nonce of this mount', async () => {
    const { wrapper, fromFrame } = await frame()
    await fromFrame({ source, type: 'error', reason: 'load' })
    await fromFrame({
      source,
      type: 'error',
      nonce: '00000000-0000-4000-8000-000000000000',
      reason: 'load',
    })
    expect(wrapper.emitted('failed')).toBeUndefined()
  })

  it('opens a web link only after the person confirms it, naming its host, with noopener', async () => {
    const { fromFrame, nonce } = await frame()
    await fromFrame({
      source,
      type: 'open',
      nonce,
      url: 'https://example.org/details?x=1',
    })
    expect(opened).not.toHaveBeenCalled()
    expect(question()!.textContent).toContain('example.org')
    await answer('Open')
    expect(opened).toHaveBeenCalledTimes(1)
    expect(opened).toHaveBeenCalledWith(
      'https://example.org/details?x=1',
      '_blank',
      'noopener,noreferrer',
    )
    expect(question()).toBeNull()
  })

  it('filters what is not a web link, and drops further requests while one is asked', async () => {
    const { fromFrame, nonce } = await frame()
    await fromFrame({ source, type: 'open', nonce, url: 'javascript:alert(1)' })
    await fromFrame({ source, type: 'open', nonce, url: 'data:text/html,x' })
    expect(question()).toBeNull()
    await fromFrame({ source, type: 'open', nonce, url: 'https://a.example/' })
    await fromFrame({ source, type: 'open', nonce, url: 'https://b.example/' })
    expect(question()!.textContent).toContain('a.example')
    await answer('Cancel')
    expect(opened).not.toHaveBeenCalled()
    expect(question()).toBeNull()
  })

  it('stops talking to the frame once it shows another document than the host page', async () => {
    const { wrapper, iframe, posted, fromFrame, nonce } = await frame()
    iframe.dispatchEvent(new Event('load'))
    expect(wrapper.emitted('failed')).toEqual([['navigated']])
    await wrapper.setProps({ attributes: { language: 'it' } })
    expect(posted).toHaveBeenCalledTimes(1)
    await fromFrame({ source, type: 'open', nonce, url: 'https://a.example/' })
    expect(question()).toBeNull()
  })

  it('sends changed options with the nonce while the host page is there', async () => {
    const { wrapper, posted, nonce } = await frame()
    await wrapper.setProps({ attributes: { language: 'it' } })
    expect(posted.mock.calls[1]![0]).toMatchObject({
      type: 'attributes',
      nonce,
      attributes: { language: 'it' },
    })
  })

  it("loads from the component's own subdomain, keeps that origin, and pins every message to it", async () => {
    const { iframe, posted, fromFrame, nonce, wrapper } = await frame()
    expect(iframe.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin',
    )
    expect(iframe.getAttribute('src')).toBe(
      `${carsharingFrameOrigin}/widget-host/?parent=${encodeURIComponent(window.location.origin)}`,
    )
    expect(posted.mock.calls[0]![1]).toBe(carsharingFrameOrigin)
    const other = `https://00000000-0000-4000-8000-000000000000.console-widgets.opendatahub.testingmachine.eu`
    await fromFrame(
      { source, type: 'error', nonce, reason: 'load' },
      undefined,
      other,
    )
    expect(wrapper.emitted('failed')).toBeUndefined()
    await fromFrame({ source, type: 'error', nonce, reason: 'load' })
    expect(wrapper.emitted('failed')).toEqual([['load']])
  })

  it('takes the origin away on a host that every component shares', async () => {
    const shared = 'http://console.localhost:8800/widget-host'
    const { iframe, posted } = await frame(shared)
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
    expect(iframe.getAttribute('src')).toMatch(
      /^http:\/\/console\.localhost:8800\/widget-host\/\?parent=/,
    )
    expect(posted.mock.calls[0]![1]).toBe('*')
  })
})
