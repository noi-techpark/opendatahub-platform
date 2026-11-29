import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'
import { mapUrlFields } from '@opendatahub/catalog-ui'

/** The longest rail search the address holds; the rail's input stops there, so a value never fails to read back. */
export const queryMaxLength = 80

/**
 * The parameters of the element in a page's address (`layers`, `map`, `sel` of the platform's
 * `mapUrlNames`, and `q`, the text of the rail's search). They carry the host's prefix, so two maps on a page
 * do not meet.
 */
export const mapElementUrl = defineUrlSchema({
  ...mapUrlFields,
  q: text({ maxLength: queryMaxLength }),
})

const prefixPattern = /^[\w.-]{1,32}$/

/** The prefix the host set, or undefined when there is none or it cannot head a parameter name. */
export function urlPrefixOf(value: string): string | undefined {
  return prefixPattern.test(value) ? value : undefined
}
