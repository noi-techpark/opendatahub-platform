import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/datasets/new: the collection the new dataset starts under. The
// page reads it once and writes nothing.
export const datasetNewUrl = defineUrlSchema({
  collection: text(),
})
