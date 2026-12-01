import type { StoreRef } from './types.ts'

/** The manifest id of every widget of the webcomponent store. */
export const STORE_WIDGET = 'store'

export const storeId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const storeVersion = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/
// A valid custom element name of plain characters: it becomes `document.createElement`'s argument.
export const elementTag = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/
export const sha384 = /^sha384-[A-Za-z0-9+/]{64}$/

/** Scripts one store version may load. */
export const MAX_STORE_SCRIPTS = 5

const MAX_TITLE = 120

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const matches = (value: unknown, pattern: RegExp): value is string =>
  typeof value === 'string' && pattern.test(value)

/** The store reference of a stored widget, or nothing when any part of it is not believable. */
export function storeRefOf(value: unknown): StoreRef | undefined {
  if (!isObject(value)) return undefined
  const { id, version, tag, integrity, title } = value
  if (
    !matches(id, storeId) ||
    !matches(version, storeVersion) ||
    !matches(tag, elementTag) ||
    tag.length > 100 ||
    !Array.isArray(integrity) ||
    integrity.length === 0 ||
    integrity.length > MAX_STORE_SCRIPTS ||
    !integrity.every((hash) => matches(hash, sha384))
  ) {
    return undefined
  }
  return {
    id: id.toLowerCase(),
    version,
    tag,
    integrity: [...(integrity as string[])],
    title: typeof title === 'string' ? title.trim().slice(0, MAX_TITLE) : '',
  }
}

export const isStoreWidget = (widget: { type: string }): boolean =>
  widget.type === STORE_WIDGET
