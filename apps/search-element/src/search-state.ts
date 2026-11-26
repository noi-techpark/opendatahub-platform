import { categoryValues } from '@opendatahub/api'
import type { Category } from '@opendatahub/catalog-ui'
import {
  defineUrlSchema,
  list,
  oneOf,
  text,
} from '@odh/design-system/url-state'

/**
 * The search of the element in a page's address, under the registry names `q` and `category` that
 * discovery reads. The element holds one category at most, written as `category=<value>`.
 */
/** The longest text the address holds; the input stops there, so a value never fails to read back. */
export const queryMaxLength = 200

export const searchElementUrl = defineUrlSchema({
  q: text({ maxLength: queryMaxLength }),
  category: list(oneOf(categoryValues), { style: 'repeat', max: 1 }),
})

const prefixPattern = /^[\w.-]{1,32}$/

/** The prefix the host set, or undefined when there is none or it cannot head a parameter name. */
export function urlPrefixOf(value: string | undefined): string | undefined {
  return value !== undefined && prefixPattern.test(value) ? value : undefined
}

export function categoryOf(value: string | undefined): Category | undefined {
  return categoryValues.find((category) => category === value)
}
