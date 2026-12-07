import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/collections
export const collectionsUrl = defineUrlSchema({
  q: text({ history: 'push' }),
  ...pagingFields(),
})
