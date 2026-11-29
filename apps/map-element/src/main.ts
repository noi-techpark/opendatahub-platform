import { configureMap } from 'opendatahub-vue-design/map'
import workerSource from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import { defineCustomElement } from 'vue'
import styles from './element.css?inline'
import MapElement from './MapElement.vue'
import { refreshTokens } from './tokens.ts'
import type { TokenTarget } from './tokens.ts'

export const tagName = 'odh-map-view'

/**
 * The style of the element is a constructable style sheet of its shadow root, which a page with a
 * Content-Security-Policy on `style-src` allows; a browser without them gets a <style> that carries
 * the nonce the page names in `<meta name="csp-nonce" content="…">`.
 */
export function cspNonce(): string | undefined {
  return (
    document
      .querySelector('meta[name="csp-nonce"]')
      ?.getAttribute('content')
      ?.trim() || undefined
  )
}

function adopt(root: ShadowRoot, css: string) {
  if ('adoptedStyleSheets' in root && typeof CSSStyleSheet !== 'undefined') {
    try {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(css)
      root.adoptedStyleSheets = [sheet]
      return
    } catch {
      // Falls through to the <style> element.
    }
  }
  const style = document.createElement('style')
  const nonce = cspNonce()
  if (nonce) style.setAttribute('nonce', nonce)
  style.textContent = css
  root.prepend(style)
}

const Base = defineCustomElement(MapElement)

const tokenTargets = new WeakMap<Element, TokenTarget>()

/** The element's own token rule, made once: a constructable sheet, else a <style> element. */
function tokenTarget(element: HTMLElement): TokenTarget | undefined {
  const root = element.shadowRoot
  if (!root) return undefined
  if ('adoptedStyleSheets' in root && typeof CSSStyleSheet !== 'undefined') {
    try {
      const sheet = new CSSStyleSheet()
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
      return { set: (css) => sheet.replaceSync(css) }
    } catch {
      // Falls through to the <style> element.
    }
  }
  const style = document.createElement('style')
  const nonce = cspNonce()
  if (nonce) style.setAttribute('nonce', nonce)
  root.prepend(style)
  return { set: (css) => (style.textContent = css) }
}

/** Sets, in the shadow root, the design tokens the page left unset where this element sits. */
function adoptTokens(element: HTMLElement) {
  let target = tokenTargets.get(element)
  if (!target) {
    target = tokenTarget(element)
    if (!target) return
    tokenTargets.set(element, target)
  }
  refreshTokens(element, target)
}

export class OdhMapView extends Base {
  constructor() {
    super()
    if (this.shadowRoot) adopt(this.shadowRoot, styles)
  }

  override connectedCallback() {
    super.connectedCallback()
    adoptTokens(this)
  }
}

// maplibre-gl 6 starts its worker from a file next to its module; the element is one file, so the
// worker is a blob made from its source, which the host's `worker-src blob:` allows.
function startWorker() {
  const blob = new Blob([workerSource], { type: 'text/javascript' })
  configureMap({ workerUrl: URL.createObjectURL(blob) })
}

if (!customElements.get(tagName)) {
  startWorker()
  customElements.define(tagName, OdhMapView)
}
