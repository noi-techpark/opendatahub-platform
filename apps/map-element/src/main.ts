import { configureMap } from 'opendatahub-vue-design/map'
import workerSource from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import { adoptStyles, adoptTokens } from '@opendatahub/widgets/tokens'
import { defineCustomElement } from 'vue'
import styles from './element.css?inline'
import MapElement from './MapElement.vue'

export const tagName = 'odh-map-view'

const Base = defineCustomElement(MapElement)

export class OdhMapView extends Base {
  constructor() {
    super()
    if (this.shadowRoot) adoptStyles(this.shadowRoot, styles)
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
