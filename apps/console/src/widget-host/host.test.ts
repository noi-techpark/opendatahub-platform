import { afterEach, describe, expect, it, vi } from 'vitest'
import { scriptPolicy, startHost } from './host.ts'
import type { HostWindow } from './host.ts'

const parentOrigin = 'https://console.example'
const hostPage = 'https://widgets.example/widget-host/'
const hash = `sha384-${'A'.repeat(64)}`
const second = `sha384-${'B'.repeat(64)}`
const nonce = '0f8fad5b-d9cb-469f-a165-70867728950e'

function host(search = `?parent=${encodeURIComponent(parentOrigin)}`) {
  const listeners: ((event: MessageEvent) => void)[] = []
  const parent = { postMessage: vi.fn() }
  const win: HostWindow = {
    location: { search, href: `${hostPage}${search}` },
    parent,
    document,
    customElements,
    addEventListener: ((
      type: string,
      listener: (event: MessageEvent) => void,
    ) => {
      if (type === 'message') listeners.push(listener)
    }) as HostWindow['addEventListener'],
    setTimeout: (handler, ms) => setTimeout(handler, ms),
    open: () => window,
  }
  startHost(win)
  const deliver = (
    data: unknown,
    from: unknown = parent,
    origin = parentOrigin,
  ) =>
    listeners.forEach((listener) =>
      listener({ data, source: from, origin } as unknown as MessageEvent),
    )
  const sent = (): Record<string, unknown>[] =>
    parent.postMessage.mock.calls.map(([message, target]) => ({
      ...(message as object),
      target,
    }))
  return { deliver, sent, parent, win }
}

const policies = () =>
  [
    ...document.head.querySelectorAll(
      'meta[http-equiv="Content-Security-Policy"]',
    ),
  ].map((meta) => meta.getAttribute('content'))

/** The store's file, as the browser would run it: it defines the element. */
function scriptsDefine(tag: string, fail = false) {
  const policyAtLoad: (string | null)[][] = []
  const append = vi
    .spyOn(document.head, 'append')
    .mockImplementation((node) => {
      policyAtLoad.push(policies())
      const script = node as HTMLScriptElement
      if (!fail && !customElements.get(tag)) {
        customElements.define(tag, class extends HTMLElement {})
      }
      script.dispatchEvent(new Event(fail ? 'error' : 'load'))
    })
  return { append, policyAtLoad }
}

const mount = (tag: string, attributes = {}, hashes = [hash]) => ({
  source: 'opendatahub-console',
  type: 'mount',
  nonce,
  tag,
  scripts: hashes.map((integrity, index) => ({
    url: `https://cdn.example/${index}.js`,
    integrity,
    module: true,
  })),
  attributes,
  lang: 'it',
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
  document.head.replaceChildren()
})

describe('the widget host page', () => {
  it('tells the console it is ready, addressed to the console origin only', () => {
    const { sent } = host()
    expect(sent()).toEqual([
      {
        source: 'opendatahub-widget-host',
        type: 'ready',
        target: parentOrigin,
      },
    ])
  })

  it('does nothing without the console origin', () => {
    const { sent } = host('')
    expect(sent()).toEqual([])
  })

  it('loads the scripts with their hashes, without credentials, then runs the element', async () => {
    const { append } = scriptsDefine('host-test-a')
    const { deliver } = host()
    deliver(mount('host-test-a', { title: 'Cars', dark: '' }))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-a')).not.toBeNull(),
    )
    const script = append.mock.calls[0]![0] as HTMLScriptElement
    expect(script.integrity).toBe(hash)
    expect(script.crossOrigin).toBe('anonymous')
    expect(script.type).toBe('module')
    const element = document.body.querySelector('host-test-a')!
    expect(element.getAttribute('title')).toBe('Cars')
    expect(element.hasAttribute('dark')).toBe(true)
    expect(element.getAttribute('lang')).toBe('it')
  })

  it('narrows its scripts to the confirmed hashes and its own file before it loads any', async () => {
    const { policyAtLoad } = scriptsDefine('host-test-p')
    const { deliver } = host()
    deliver(mount('host-test-p', {}, [hash, second]))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-p')).not.toBeNull(),
    )
    const expected = `script-src '${hash}' '${second}' https://widgets.example/widget-host/host.js; worker-src blob:`
    expect(policies()).toEqual([expected])
    expect(policyAtLoad).toEqual([[expected], [expected]])
  })

  it('leaves out of its policy every file the hashes do not name, so a chunk is refused', () => {
    const policy = scriptPolicy([hash], 'https://w.example/widget-host/host.js')
    const [scripts, workers] = policy.split('; ')
    expect(scripts!.replace('script-src ', '').split(' ')).toEqual([
      `'${hash}'`,
      'https://w.example/widget-host/host.js',
    ])
    expect(workers).toBe('worker-src blob:')
    expect(policy).not.toMatch(/unsafe|strict-dynamic|https:\/\/cdn/)
  })

  it('refuses a script without a sha384 hash, an unsafe tag or a mount without a nonce', async () => {
    const { append } = scriptsDefine('host-test-r')
    const { deliver } = host()
    deliver(mount('host-test-r', {}, ['sha256-x']))
    deliver(mount('Host-Test-R'))
    deliver({ ...mount('host-test-r'), nonce: undefined })
    await Promise.resolve()
    expect(append).not.toHaveBeenCalled()
    expect(policies()).toEqual([])
  })

  it('updates the attributes with the nonce only, never style or an event handler', async () => {
    scriptsDefine('host-test-b')
    const { deliver } = host()
    deliver(mount('host-test-b', { dark: '', onclick: 'x', style: 'x' }))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-b')).not.toBeNull(),
    )
    const element = document.body.querySelector('host-test-b')!
    expect(element.hasAttribute('onclick')).toBe(false)
    expect(element.hasAttribute('style')).toBe(false)
    deliver({
      source: 'opendatahub-console',
      type: 'attributes',
      attributes: { dark: null },
      lang: 'de',
    })
    expect(element.hasAttribute('dark')).toBe(true)
    deliver({
      source: 'opendatahub-console',
      type: 'attributes',
      nonce,
      attributes: { dark: null, title: 'New' },
      lang: 'de',
    })
    expect(element.hasAttribute('dark')).toBe(false)
    expect(element.getAttribute('title')).toBe('New')
  })

  it('ignores messages from another window or origin', async () => {
    const { append } = scriptsDefine('host-test-c')
    const { deliver } = host()
    deliver(mount('host-test-c'), {}, parentOrigin)
    deliver(mount('host-test-c'), undefined, 'https://evil.example')
    await Promise.resolve()
    expect(append).not.toHaveBeenCalled()
  })

  it('reports a script that does not load, with the nonce', async () => {
    scriptsDefine('host-test-d', true)
    const { deliver, sent } = host()
    deliver(mount('host-test-d'))
    await vi.waitFor(() =>
      expect(sent()).toContainEqual(
        expect.objectContaining({ type: 'error', reason: 'load', nonce }),
      ),
    )
    expect(document.body.querySelector('host-test-d')).toBeNull()
  })

  it('hands a link to the console, with the nonce, instead of following it', async () => {
    scriptsDefine('host-test-e')
    const { deliver, sent } = host()
    deliver(mount('host-test-e'))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-e')).not.toBeNull(),
    )
    const anchor = document.createElement('a')
    anchor.href = 'https://example.org/details'
    document.body.append(anchor)
    anchor.click()
    expect(sent()).toContainEqual(
      expect.objectContaining({
        type: 'open',
        nonce,
        url: 'https://example.org/details',
      }),
    )
  })

  it('puts the element in the page with its attributes before any script runs', async () => {
    const present: boolean[] = []
    vi.spyOn(document.head, 'append').mockImplementation((node) => {
      const element = document.body.querySelector('host-test-f')
      present.push(element?.getAttribute('title') === 'Cars')
      ;(node as HTMLScriptElement).dispatchEvent(new Event('load'))
    })
    const { deliver } = host()
    deliver(mount('host-test-f', { title: 'Cars' }))
    await vi.waitFor(() => expect(present).toEqual([true]))
  })

  it('accepts a script that fills its elements without defining one', async () => {
    vi.spyOn(document.head, 'append').mockImplementation((node) => {
      document.body
        .querySelectorAll('host-test-g')
        .forEach((element) => (element.textContent = 'Cases today'))
      ;(node as HTMLScriptElement).dispatchEvent(new Event('load'))
    })
    const { deliver, sent } = host()
    deliver(mount('host-test-g'))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-g')?.textContent).toBe(
        'Cases today',
      ),
    )
    await Promise.resolve()
    expect(sent()).not.toContainEqual(
      expect.objectContaining({ type: 'error' }),
    )
  })

  it('reports an element that is neither defined nor rendered', async () => {
    vi.useFakeTimers()
    vi.spyOn(document.head, 'append').mockImplementation((node) =>
      (node as HTMLScriptElement).dispatchEvent(new Event('load')),
    )
    const { deliver, sent } = host()
    deliver(mount('host-test-h'))
    await vi.advanceTimersByTimeAsync(10_000)
    expect(sent()).toContainEqual(
      expect.objectContaining({ type: 'error', reason: 'undefined', nonce }),
    )
    vi.useRealTimers()
  })

  it('turns window.open into a link the console asks about, and opens nothing itself', async () => {
    scriptsDefine('host-test-i')
    const { deliver, sent, win } = host()
    deliver(mount('host-test-i'))
    await vi.waitFor(() =>
      expect(document.body.querySelector('host-test-i')).not.toBeNull(),
    )
    expect(win.open('https://example.org/book', '_blank')).toBeNull()
    expect(win.open('/relative')).toBeNull()
    win.open('')
    expect(sent().filter((message) => message.type === 'open')).toEqual([
      expect.objectContaining({ nonce, url: 'https://example.org/book' }),
      expect.objectContaining({
        nonce,
        url: 'https://widgets.example/relative',
      }),
    ])
  })
})
