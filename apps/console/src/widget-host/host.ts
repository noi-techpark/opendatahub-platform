import { loadScripts } from '../dashboard/scripts.ts'
import {
  isElementTag,
  isObject,
  isWidgetAttribute,
  sha384,
} from '../dashboard/untrusted.ts'
import { noncePattern } from './protocol.ts'
import type { HostMessage, HostScript } from './protocol.ts'

// What the page needs of its window, so a test can hand it one.
export interface HostWindow {
  location: { search: string; href: string }
  parent: { postMessage: (message: unknown, targetOrigin: string) => void }
  document: Document
  customElements: CustomElementRegistry
  addEventListener: Window['addEventListener']
  setTimeout: (handler: () => void, ms: number) => unknown
}

const DEFINE_TIMEOUT_MS = 10_000

function scriptsOf(value: unknown): HostScript[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined
  const scripts = value.filter(
    (entry): entry is HostScript =>
      isObject(entry) &&
      typeof entry.url === 'string' &&
      typeof entry.integrity === 'string' &&
      sha384.test(entry.integrity) &&
      typeof entry.module === 'boolean',
  )
  return scripts.length === value.length ? scripts : undefined
}

function apply(element: Element, attributes: unknown, lang: unknown) {
  if (isObject(attributes)) {
    for (const [name, value] of Object.entries(attributes)) {
      if (!isWidgetAttribute(name)) continue
      if (value === null) element.removeAttribute(name)
      else if (typeof value === 'string') element.setAttribute(name, value)
    }
  }
  if (typeof lang === 'string') element.setAttribute('lang', lang)
}

/**
 * The policy the page adds to itself before it loads the widget: scripts with the confirmed hashes
 * and its own file, nothing else, so a chunk or a script the widget adds later is refused.
 */
export function scriptPolicy(hashes: string[], hostScript: string): string {
  return `script-src ${[...hashes.map((hash) => `'${hash}'`), hostScript].join(' ')}`
}

/**
 * The widget host: told by the console which element to run, it narrows its own policy to the
 * confirmed hashes, loads the store's scripts with them (the response's policy allows the store's
 * origins only), and puts the element in the page. Links are handed to the console, which asks the
 * person before it opens them in a new tab, since the sandbox lets the page open nothing itself.
 * Messages count only from the console's origin, named in `?parent=`, and after `mount` only with
 * its nonce; the page takes one element in its life.
 */
export function startHost(win: HostWindow): void {
  const parent = new URLSearchParams(win.location.search).get('parent')
  if (!parent) return
  const doc = win.document
  const ownScript = new URL('host.js', win.location.href)
  const hostScript = `${ownScript.origin}${ownScript.pathname}`
  let mounted: Element | undefined
  let nonce: string | undefined

  const send = (message: HostMessage) => win.parent.postMessage(message, parent)
  const fail = (reason: 'load' | 'undefined') =>
    send({
      source: 'opendatahub-widget-host',
      type: 'error',
      nonce: nonce!,
      reason,
    })

  const defined = (tag: string) =>
    Promise.race([
      win.customElements.whenDefined(tag).then(() => true),
      new Promise<boolean>((resolve) =>
        win.setTimeout(() => resolve(false), DEFINE_TIMEOUT_MS),
      ),
    ])

  function restrictScripts(scripts: HostScript[]) {
    const meta = doc.createElement('meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content = scriptPolicy(
      scripts.map((script) => script.integrity),
      hostScript,
    )
    doc.head.prepend(meta)
  }

  async function mount(message: Record<string, unknown>) {
    const scripts = scriptsOf(message.scripts)
    const { tag } = message
    if (nonce || !scripts || !isElementTag(tag)) return
    if (typeof message.nonce !== 'string' || !noncePattern.test(message.nonce))
      return
    nonce = message.nonce
    restrictScripts(scripts)
    try {
      await loadScripts(doc, scripts)
    } catch {
      fail('load')
      return
    }
    if (!(await defined(tag))) {
      fail('undefined')
      return
    }
    mounted = doc.createElement(tag)
    apply(mounted, message.attributes, message.lang)
    doc.body.append(mounted)
  }

  win.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== win.parent || event.origin !== parent) return
    const data: unknown = event.data
    if (!isObject(data) || data.source !== 'opendatahub-console') return
    if (data.type === 'mount') void mount(data)
    if (data.type === 'attributes' && mounted && data.nonce === nonce) {
      apply(mounted, data.attributes, data.lang)
    }
  })

  doc.addEventListener(
    'click',
    (event) => {
      const anchor = event
        .composedPath()
        .find(
          (node): node is HTMLAnchorElement =>
            (node as Element).localName === 'a' &&
            !!(node as HTMLAnchorElement).href,
        )
      if (!anchor) return
      event.preventDefault()
      if (!nonce) return
      send({
        source: 'opendatahub-widget-host',
        type: 'open',
        nonce,
        url: anchor.href,
      })
    },
    true,
  )

  send({ source: 'opendatahub-widget-host', type: 'ready' })
}
