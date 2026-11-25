import tokens from '@odh/design-system/tokens.css?raw'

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
