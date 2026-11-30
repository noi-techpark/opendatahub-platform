import { configureMap } from 'opendatahub-vue-design/map'
import workerSource from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import { adoptTokens, cspNonce } from '@opendatahub/widgets/tokens'
import { defineCustomElement } from 'vue'
import styles from './element.css?inline'
import MapElement from './MapElement.vue'

export const tagName = 'odh-map-view'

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
