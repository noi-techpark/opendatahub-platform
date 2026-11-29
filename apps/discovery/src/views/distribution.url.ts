import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'

/** URL schema of /distributions/:id and /distributions/:id/schema: the words that narrow the time series or the schema fields. The map tab has `mapUrl`. */
export const distributionUrl = defineUrlSchema({
  q: text(),
})
