import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/distributions/new: the dataset the new distribution starts under. The
// page reads it once and writes nothing.
export const distributionNewUrl = defineUrlSchema({
  dataset: text(),
})
