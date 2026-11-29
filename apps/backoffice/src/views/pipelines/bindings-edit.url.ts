import { defineUrlSchema, oneOf, text } from 'opendatahub-vue-design/url-state'
import { bindingScopes } from '../../components/pipelines/bindings/bindings-list.ts'

// URL schema of /catalog/pipelines/bindings/new: what the form starts with. The page reads it
// once and writes nothing; the form itself is never in the link.
export const bindingNewUrl = defineUrlSchema({
  flow: text(),
  scope: oneOf(bindingScopes),
  dataset: text(),
  distribution: text(),
  standard: text(),
  nature: text(),
})
