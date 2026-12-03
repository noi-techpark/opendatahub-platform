import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'

// URL schema of /catalog/providers: the name search, applied while it is typed.
export const providersUrl = defineUrlSchema({
  q: text(),
})
