import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'

/** The longest text the address holds; the input stops there, so a value never fails to read back. */
export const queryMaxLength = 200

/** The search of the element in a page's address, under the registry name `q` that discovery reads. */
export const searchElementUrl = defineUrlSchema({
  q: text({ maxLength: queryMaxLength }),
})

const prefixPattern = /^[\w.-]{1,32}$/

/** The prefix the host set, or undefined when there is none or it cannot head a parameter name. */
export function urlPrefixOf(value: string | undefined): string | undefined {
  return value !== undefined && prefixPattern.test(value) ? value : undefined
}
