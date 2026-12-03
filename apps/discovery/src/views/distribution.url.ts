import { defineUrlSchema, oneOf, text } from 'opendatahub-vue-design/url-state'

/**
 * URL schema of /distributions/:id and /distributions/:id/schema: the words that narrow the time
 * series or the schema fields, and on the schema tab the field whose details are open and the two
 * filters (`empty=hide` and `deprecated=hide`). The map tab has `mapUrl`.
 */
export const distributionUrl = defineUrlSchema({
  q: text(),
  field: text({ history: 'push', maxLength: 300 }),
  empty: oneOf(['hide'], { history: 'push' }),
  deprecated: oneOf(['hide'], { history: 'push' }),
})
