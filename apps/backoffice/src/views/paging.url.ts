import { int, oneOf, text } from '@odh/design-system/url-state'
import { pageSizes } from '../api/paging.ts'

const sizes = pageSizes.map(String)

// `page` and `pagesize` of a numbered list; both are absent from the link at their default.
export function pagingFields(defaultSize: (typeof pageSizes)[number] = 50) {
  return {
    page: int({ min: 1, default: 1 }),
    pagesize: oneOf(sizes, { default: String(defaultSize) }),
  }
}

// A list read by cursor: `page` counts the pages walked, `cursor` opens the one the link names.
export function cursorFields(defaultSize: (typeof pageSizes)[number] = 20) {
  return {
    ...pagingFields(defaultSize),
    cursor: text({ history: 'push' }),
  }
}

export function pageSizeOf(state: { pagesize: string }) {
  return Number(state.pagesize)
}
