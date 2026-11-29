import { int, oneOf } from 'opendatahub-vue-design/url-state'
import { pageSizes } from '../api/paging.ts'

const sizes = pageSizes.map(String)

// `page` and `pagesize` of a numbered list; both are absent from the link at their default.
export function pagingFields(defaultSize: (typeof pageSizes)[number] = 50) {
  return {
    page: int({ min: 1, default: 1 }),
    pagesize: oneOf(sizes, { default: String(defaultSize) }),
  }
}

export function pageSizeOf(state: { pagesize: string }) {
  return Number(state.pagesize)
}
