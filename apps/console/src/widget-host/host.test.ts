import { afterEach, describe, expect, it, vi } from 'vitest'
import { startHost } from './host.ts'
import type { HostWindow } from './host.ts'

const parentOrigin = 'https://console.example'
const hash = `sha384-${'A'.repeat(64)}`

function host(search = `?parent=${encodeURIComponent(parentOrigin)}`) {
  const listeners: ((event: MessageEvent) => void)[] = []
  const parent = { postMessage: vi.fn() }
  const win: HostWindow = {
    location: { search },
    parent,
    document,
    customElements,
    addEventListener: ((
      type: string,
      listener: (event: MessageEvent) => void,
    ) => {
      if (type === 'message') listeners.push(listener)
    }) as HostWindow['addEventListener'],
    ResizeObserver: class {
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver,
    setTimeout: (handler, ms) => setTimeout(handler, ms),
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
  return { deliver, sent, parent }
}

/** The store's file, as the browser would run it: it defines the element. */
function scriptsDefine(tag: string, fail = false) {
  return vi.spyOn(document.head, 'append').mockImplementation((node) => {
    const script = node as HTMLScriptElement
    if (!fail && !customElements.get(tag)) {
      customElements.define(tag, class extends HTMLElement {})
    }
    script.dispatchEvent(new Event(fail ? 'error' : 'load'))
  })
}

const mount = (tag: string, attributes = {}) => ({
  source: 'opendatahub-console',
  type: 'mount',
  tag,
  scripts: [{ url: 'https://cdn.example/x.js', integrity: hash, module: true }],
  attributes,
  lang: 'it',
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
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
    const append = scriptsDefine('host-test-a')
    const { deliver, sent } = host()
    deliver(mount('host-test-a', { title: 'Cars', dark: '' }))
    await vi.waitFor(() =>
      expect(sent().map((m) => m.type)).toContain('mounted'),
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

  it('updates the attributes, and removes one set to null', async () => {
    scriptsDefine('host-test-b')
    const { deliver, sent } = host()
    deliver(mount('host-test-b', { dark: '' }))
    await vi.waitFor(() => expect(sent()).toHaveLength(2))
    deliver({
      source: 'opendatahub-console',
      type: 'attributes',
      attributes: { dark: null, title: 'New' },
      lang: 'de',
    })
    const element = document.body.querySelector('host-test-b')!
    expect(element.hasAttribute('dark')).toBe(false)
    expect(element.getAttribute('title')).toBe('New')
  })

  it('ignores messages from another window or origin', async () => {
    const append = scriptsDefine('host-test-c')
    const { deliver } = host()
    deliver(mount('host-test-c'), {}, parentOrigin)
    deliver(mount('host-test-c'), undefined, 'https://evil.example')
    await Promise.resolve()
    expect(append).not.toHaveBeenCalled()
  })

  it('reports a script that does not load', async () => {
    scriptsDefine('host-test-d', true)
    const { deliver, sent } = host()
    deliver(mount('host-test-d'))
    await vi.waitFor(() =>
      expect(sent()).toContainEqual(
        expect.objectContaining({ type: 'error', reason: 'load' }),
      ),
    )
    expect(document.body.querySelector('host-test-d')).toBeNull()
  })

  it('hands a link to the console instead of following it', () => {
    const { sent } = host()
    const anchor = document.createElement('a')
    anchor.href = 'https://example.org/details'
    document.body.append(anchor)
    anchor.click()
    expect(sent()).toContainEqual(
      expect.objectContaining({
        type: 'open',
        url: 'https://example.org/details',
      }),
    )
  })
})
