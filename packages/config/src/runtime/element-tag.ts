/** A valid custom element name of plain characters, as `document.createElement` takes it. */
export const elementTag = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/

const maxTagLength = 100

export const isElementTag = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= maxTagLength &&
  elementTag.test(value)
