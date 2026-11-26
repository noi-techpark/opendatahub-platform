import { defineUrlSchema, text } from '@odh/design-system/url-state'

// URL schema of /catalog/datasets
export const datasetsUrl = defineUrlSchema({
  q: text({ history: 'push' }),
})
