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
  open: (url?: string | URL, target?: string, features?: string) => unknown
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
 * and its own file, nothing else, so a chunk or a script the widget adds later is refused. Without
 * its own `worker-src`, this `script-src` would also govern workers and refuse the `blob:` workers
 * of map libraries that the response's policy allows: of two policies the narrower wins.
 */
export function scriptPolicy(hashes: string[], hostScript: string): string {
  const scripts = [...hashes.map((hash) => `'${hash}'`), hostScript]
  return `script-src ${scripts.join(' ')}; worker-src blob:`
}

/**
 * The widget host: told by the console which element to run, it puts the element in the page with
 * its attributes, narrows its own policy to the confirmed hashes and loads the store's scripts with
 * them (the response's policy allows the store's origins only). The element comes first because some
 * store scripts look for their tag once, when they run, instead of defining a custom element. Links
 * and `window.open` are handed to the console, which asks the person before it opens them in a new
 * tab, since the sandbox lets the page open nothing itself. Messages count only from the console's
 * origin, named in `?parent=`, and after `mount` only with its nonce; the page takes one element in
 * its life.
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
  // A script that fills elements of its tag instead of defining one renders all the same.
  const rendered = (element: Element) =>
    element.hasChildNodes() || element.shadowRoot !== null

  const openLink = (url: string) => {
    if (!nonce) return
    send({ source: 'opendatahub-widget-host', type: 'open', nonce, url })
  }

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
    const element = doc.createElement(tag)
    apply(element, message.attributes, message.lang)
    doc.body.append(element)
    mounted = element
    restrictScripts(scripts)
    try {
      await loadScripts(doc, scripts)
    } catch {
      element.remove()
      fail('load')
      return
    }
    if (!rendered(element) && !(await defined(tag)) && !rendered(element)) {
      fail('undefined')
    }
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
      openLink(anchor.href)
    },
    true,
  )

  // The sandbox refuses popups; a widget's window.open becomes a link the person is asked about.
  win.open = (url) => {
    const given = url === undefined ? '' : String(url)
    if (given !== '' && URL.canParse(given, win.location.href)) {
      openLink(new URL(given, win.location.href).href)
    }
    return null
  }

  send({ source: 'opendatahub-widget-host', type: 'ready' })
}
