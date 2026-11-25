import tokens from '@odh/design-system/tokens.css?raw'

/**
 * The design tokens as registered custom properties with their values as the initial value. A
 * token the page sets on an ancestor still reaches the map through the shadow root; one it does
 * not set falls back to the design system's value, which a `:host` rule could not do without
 * hiding the page's own.
 */
export function tokenSheet(css: string = tokens): string {
  return [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);/g)]
    .map(
      ([, name, value]) =>
        `@property ${name} { syntax: '*'; inherits: true; initial-value: ${value!.trim()}; }`,
    )
    .join('\n')
}

let registered = false

/** Registers the tokens once for the document the element lives in; a browser without constructable style sheets keeps the tokens the page defines. */
export function registerTokens(
  target: Document = document,
  css: string = tokenSheet(),
) {
  if (registered) return
  registered = true
  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    target.adoptedStyleSheets = [...target.adoptedStyleSheets, sheet]
  } catch {
    // Without constructable style sheets the page's own tokens apply, as in every console.
  }
}
