import type {
  Attributes,
  ConsoleMessage,
  HostMessage,
  HostScript,
} from './protocol.ts'

// What the page needs of its window, so a test can hand it one.
export interface HostWindow {
  location: { search: string }
  parent: { postMessage: (message: unknown, targetOrigin: string) => void }
  document: Document
  customElements: CustomElementRegistry
  addEventListener: Window['addEventListener']
  ResizeObserver: typeof ResizeObserver
  setTimeout: (handler: () => void, ms: number) => unknown
}

const tagPattern = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/
const attributeName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/
const DEFINE_TIMEOUT_MS = 10_000

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function scriptsOf(value: unknown): HostScript[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined
  const scripts = value.filter(
    (entry): entry is HostScript =>
      isObject(entry) &&
      typeof entry.url === 'string' &&
      typeof entry.integrity === 'string' &&
      typeof entry.module === 'boolean',
  )
  return scripts.length === value.length ? scripts : undefined
}

function apply(element: Element, attributes: unknown, lang: unknown) {
  if (isObject(attributes)) {
    for (const [name, value] of Object.entries(attributes)) {
      if (!attributeName.test(name)) continue
      if (value === null) element.removeAttribute(name)
      else if (typeof value === 'string') element.setAttribute(name, value)
    }
  }
  if (typeof lang === 'string') element.setAttribute('lang', lang)
}

/**
 * The widget host: told by the console which element to run, it loads the store's scripts with
 * their hashes (the page's policy allows the store's origins only), puts the element in the page
 * and reports its height. Links are handed to the console, which opens them in a new tab, since
 * the sandbox lets the page open nothing itself. Messages count only from the console's origin,
 * named in `?parent=`, and the page takes one element in its life.
 */
export function startHost(win: HostWindow): void {
  const parent = new URLSearchParams(win.location.search).get('parent')
  if (!parent) return
  const doc = win.document
  let mounted: Element | undefined
  let busy = false

  const send = (message: HostMessage) => win.parent.postMessage(message, parent)

  const load = (script: HostScript) =>
    new Promise<void>((resolve, reject) => {
      const element = doc.createElement('script')
      if (script.module) element.type = 'module'
      element.src = script.url
      element.integrity = script.integrity
      element.crossOrigin = 'anonymous'
      element.referrerPolicy = 'no-referrer'
      element.addEventListener('load', () => resolve())
      element.addEventListener('error', () => reject(new Error(script.url)))
      doc.head.append(element)
    })

  const defined = (tag: string) =>
    Promise.race([
      win.customElements.whenDefined(tag).then(() => true),
      new Promise<boolean>((resolve) =>
        win.setTimeout(() => resolve(false), DEFINE_TIMEOUT_MS),
      ),
    ])

  async function mount(message: Record<string, unknown>) {
    const scripts = scriptsOf(message.scripts)
    const tag = message.tag
    if (busy || mounted || !scripts) return
    if (typeof tag !== 'string' || !tagPattern.test(tag)) return
    busy = true
    try {
      for (const script of scripts) await load(script)
    } catch {
      send({ source: 'opendatahub-widget-host', type: 'error', reason: 'load' })
      return
    }
    if (!(await defined(tag))) {
      send({
        source: 'opendatahub-widget-host',
        type: 'error',
        reason: 'undefined',
      })
      return
    }
    mounted = doc.createElement(tag)
    apply(mounted, message.attributes, message.lang)
    doc.body.append(mounted)
    send({ source: 'opendatahub-widget-host', type: 'mounted' })
  }

  win.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== win.parent || event.origin !== parent) return
    const data: unknown = event.data
    if (!isObject(data) || data.source !== 'opendatahub-console') return
    const type = data.type as ConsoleMessage['type']
    if (type === 'mount') void mount(data)
    if (type === 'attributes' && mounted) {
      apply(mounted, data.attributes as Attributes, data.lang)
    }
  })

  new win.ResizeObserver(() =>
    send({
      source: 'opendatahub-widget-host',
      type: 'size',
      height: Math.ceil(doc.documentElement.scrollHeight),
    }),
  ).observe(doc.body)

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
      send({
        source: 'opendatahub-widget-host',
        type: 'open',
        url: anchor.href,
      })
    },
    true,
  )

  send({ source: 'opendatahub-widget-host', type: 'ready' })
}
