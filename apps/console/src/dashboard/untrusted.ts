/**
 * Checks of values the console did not make: links, stored documents, the store's answers and the
 * messages of other windows. Pure, so the widget host's own bundle carries them too.
 */

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A valid custom element name of plain characters: it becomes `document.createElement`'s argument. */
export const elementTag = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/

const MAX_TAG_LENGTH = 100

export const isElementTag = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= MAX_TAG_LENGTH &&
  elementTag.test(value)

/** A Subresource Integrity hash of the one algorithm the console accepts. */
export const sha384 = /^sha384-[A-Za-z0-9+/]{64}$/

const attributeName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/

/**
 * A name a store widget's option may set as an attribute of its element: plain characters, and
 * never `style` or an event handler (`on…`), which would let a link write CSS or script.
 */
export const isWidgetAttribute = (name: string): boolean =>
  attributeName.test(name) &&
  name.toLowerCase() !== 'style' &&
  !/^on/i.test(name)
