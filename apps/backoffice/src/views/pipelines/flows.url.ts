import { defineUrlSchema, flag, text } from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/pipelines/flows
export const flowsUrl = defineUrlSchema({
  q: text(),
  paused: flag(),
  inactive: flag(),
})
