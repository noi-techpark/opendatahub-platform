import { adoptStyles, adoptTokens } from '@opendatahub/widgets/tokens'
import { defineCustomElement } from 'vue'
import ChangelogElement from './ChangelogElement.vue'
import styles from './element.css?inline'

export const tagName = 'opendatahub-changelog'

const Base = defineCustomElement(ChangelogElement)

export class OpenDataHubChangelog extends Base {
  constructor() {
    super()
    if (this.shadowRoot) adoptStyles(this.shadowRoot, styles)
  }

  override connectedCallback() {
    super.connectedCallback()
    adoptTokens(this)
  }
}

if (!customElements.get(tagName)) {
  customElements.define(tagName, OpenDataHubChangelog)
}
