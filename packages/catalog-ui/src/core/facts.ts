import { formatFactValue } from './format.ts'
import { labelIn } from './text.ts'
import type { Fact, FactValue, Language } from './types.ts'

export const factListLimit = 3

export interface FactRow {
  key: string
  label: string
  value: string
  /** Every value of a list too long to show whole; `value` holds the first few. */
  all?: string[]
}

/** A zero, an empty string, an empty list and a range with no end say nothing a person can use. */
function isEmpty(value: FactValue) {
  if (typeof value === 'number') return value === 0
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return !value.from && !value.to
}

/** The facts of a distribution as rows, in the order the API gives them and in the page language. */
export function factRows(
  facts: Fact[],
  lang: Language,
  limit = factListLimit,
): FactRow[] {
  return facts
    .filter((fact) => !isEmpty(fact.value))
    .map((fact) => {
      const label = labelIn(fact.label, lang) ?? fact.key
      if (Array.isArray(fact.value) && fact.value.length > limit) {
        return {
          key: fact.key,
          label,
          value: fact.value.slice(0, limit).join(', '),
          all: fact.value,
        }
      }
      return {
        key: fact.key,
        label,
        value: formatFactValue(fact.value, fact.unit, lang),
      }
    })
}
