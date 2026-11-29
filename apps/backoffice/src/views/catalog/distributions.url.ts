import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'
import { pagingFields } from '../paging.url.ts'

// URL schema of /catalog/distributions
export const distributionsUrl = defineUrlSchema({
  // Only the distributions of this dataset id.
  dataset: text({ history: 'push' }),
  ...pagingFields(),
})
