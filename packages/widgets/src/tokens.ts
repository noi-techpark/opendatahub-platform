// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import tokens from 'opendatahub-vue-design/tokens.css?raw'

/** Every custom property of the design system's `tokens.css` with its value. */
export function tokenDefaults(css: string = tokens): Array<[string, string]> {
  return [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);/g)].map(
    ([, name, value]) => [name!, value!.trim()],
  )
}

/**
 * A `:host` rule with the tokens the page has not set where the element sits, and only those: a
 * token the page sets, on any ancestor, reaches the shadow root by inheritance, and a rule on the
 * host would hide it. Empty when the page sets them all.
 */
export function missingTokens(
  host: Element,
  css: string = tokens,
  computed: CSSStyleDeclaration = getComputedStyle(host),
): string {
  const unset = tokenDefaults(css).filter(
    ([name]) => computed.getPropertyValue(name).trim() === '',
  )
  if (unset.length === 0) return ''
  return `:host { ${unset.map(([name, value]) => `${name}: ${value};`).join(' ')} }`
}

/** Where the element's own token rule lives: a constructable sheet or a <style> element. */
export interface TokenTarget {
  set: (css: string) => void
}

/**
 * Sets the element's token rule from what the page left unset. The element's own rule is emptied
 * first: measured with it in place, every token the rule sets would look set by the page, and the
 * next connection would write an empty rule.
 */
export function refreshTokens(
  host: Element,
  target: TokenTarget,
  css: string = tokens,
  computed: () => CSSStyleDeclaration = () => getComputedStyle(host),
) {
  target.set('')
  target.set(missingTokens(host, css, computed()))
}

/**
 * The style of an element is a constructable style sheet of its shadow root, which a page with a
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

/** Sets, in the shadow root of `element`, the design tokens the page left unset where it sits. */
export function adoptTokens(element: HTMLElement) {
  let target = tokenTargets.get(element)
  if (!target) {
    target = tokenTarget(element)
    if (!target) return
    tokenTargets.set(element, target)
  }
  refreshTokens(element, target)
}

/**
 * An element's own styles in its shadow root: a constructable sheet, which a page with a
 * Content-Security-Policy on `style-src` allows, else a <style> that carries the page's nonce.
 */
export function adoptStyles(root: ShadowRoot, css: string) {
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
