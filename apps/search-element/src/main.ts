import { defineCustomElement } from 'vue'
import SearchElement from './SearchElement.ce.vue'

export const tagName = 'odh-search'

/**
 * The style of the element is a <style> in its shadow root, which a page with a Content-Security-Policy
 * on `style-src` refuses without its nonce. The page names it in `<meta name="csp-nonce" content="…">`
 * before the module loads; without one the styles carry no nonce.
 */
export function cspNonce(): string | undefined {
  return (
    document
      .querySelector('meta[name="csp-nonce"]')
      ?.getAttribute('content')
      ?.trim() || undefined
  )
}

// Vue reads `nonce` from the definition, which its types for a single-file component do not list.
export const OdhSearch = defineCustomElement(
  Object.assign(SearchElement, { nonce: cspNonce() }),
)

if (!customElements.get(tagName)) customElements.define(tagName, OdhSearch)
