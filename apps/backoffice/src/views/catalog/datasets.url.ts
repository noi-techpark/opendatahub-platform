import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/datasets
export const datasetsUrl = defineUrlSchema({
  // Only the datasets of this collection id.
  collection: text({ history: 'push' }),
  ...pagingFields(),
})
