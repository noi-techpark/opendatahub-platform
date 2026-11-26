import { defineUrlSchema, text } from '@odh/design-system/url-state'

// URL schema of /catalog/distributions
export const distributionsUrl = defineUrlSchema({
  // Only the distributions of this dataset id.
  dataset: text({ history: 'push' }),
})
