import { defineUrlSchema, text } from '@odh/design-system/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/datasets
export const datasetsUrl = defineUrlSchema({
  q: text({ history: 'push' }),
  ...pagingFields(),
})
