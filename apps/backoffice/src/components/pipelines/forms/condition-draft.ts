import {
  CONDITION_OPERATORS,
  operatorOf,
  type Condition,
  type ConditionOperator,
} from '../../../flowdoc/index.ts'
import type { MessageKey } from '@opendatahub/i18n'
import type { Issue } from './messages.ts'
import { literalText, parseLiteral, type LiteralType } from './literals.ts'

export const OPERATOR_LABELS = {
  equals: 'backoffice.pipelines.forms.operator.equals',
  notEquals: 'backoffice.pipelines.forms.operator.notEquals',
  in: 'backoffice.pipelines.forms.operator.in',
  notIn: 'backoffice.pipelines.forms.operator.notIn',
  exists: 'backoffice.pipelines.forms.operator.exists',
  greaterThan: 'backoffice.pipelines.forms.operator.greaterThan',
  lessThan: 'backoffice.pipelines.forms.operator.lessThan',
} as const satisfies Record<ConditionOperator, MessageKey>

export const OPERATORS = CONDITION_OPERATORS

// A condition as the form holds it while it is being edited: text, not yet a valid condition.
export interface ConditionDraft {
  field: string
  operator: ConditionOperator
  // The value of a single-value operator, or the comma-separated items of `in` and `notIn`.
  value: string
}

export type Built =
  | { kind: 'ok'; condition: Condition }
  | { kind: 'incomplete' }
  | { kind: 'error'; issue: Issue }

export const emptyDraft: ConditionDraft = {
  field: '',
  operator: 'equals',
  value: '',
}

function itemText(item: unknown): string {
  return literalText(item, 'any')
}

export function draftOf(condition: Condition): ConditionDraft {
  const operator = operatorOf(condition) ?? 'equals'
  const value = condition[operator]
  if (Array.isArray(value)) {
    return {
      field: condition.field,
      operator,
      value: value.map(itemText).join(', '),
    }
  }
  return {
    field: condition.field,
    operator,
    value: operator === 'exists' ? String(value) : itemText(value),
  }
}

function splitItems(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

// Reads the value text with the type of the field; `choices` map the text back to the allowed
// values, which may be numbers.
function parseValue(
  text: string,
  type: LiteralType,
  choices: unknown[] | undefined,
): { ok: true; value: unknown } | { ok: false; issue: Issue } {
  const choice = choices?.find((item) => String(item) === text)
  if (choice !== undefined) {
    return { ok: true, value: choice }
  }
  if (choices && text !== '') {
    return {
      ok: false,
      issue: {
        key: 'backoffice.pipelines.forms.condition.chooseOne',
        values: { choices: choices.join(', ') },
      },
    }
  }
  return parseLiteral(text, type === 'file' ? 'any' : type)
}

export function buildCondition(
  draft: ConditionDraft,
  type: LiteralType,
  choices?: unknown[],
): Built {
  const field = draft.field.trim()
  if (field === '') {
    return { kind: 'incomplete' }
  }
  const operator = draft.operator
  if (operator === 'exists') {
    return {
      kind: 'ok',
      condition: { field, exists: draft.value !== 'false' },
    }
  }
  if (operator === 'in' || operator === 'notIn') {
    const items: unknown[] = []
    for (const text of splitItems(draft.value)) {
      const parsed = parseValue(text, type, choices)
      if (!parsed.ok) {
        return { kind: 'error', issue: parsed.issue }
      }
      items.push(parsed.value)
    }
    return items.length === 0
      ? { kind: 'incomplete' }
      : { kind: 'ok', condition: { field, [operator]: items } as Condition }
  }
  if (operator === 'greaterThan' || operator === 'lessThan') {
    const parsed = parseLiteral(draft.value, 'number')
    if (!parsed.ok) {
      return { kind: 'error', issue: parsed.issue }
    }
    return parsed.value === undefined
      ? { kind: 'incomplete' }
      : {
          kind: 'ok',
          condition: { field, [operator]: parsed.value } as Condition,
        }
  }
  const parsed = parseValue(draft.value.trim(), type, choices)
  if (!parsed.ok) {
    return { kind: 'error', issue: parsed.issue }
  }
  return parsed.value === undefined
    ? { kind: 'incomplete' }
    : {
        kind: 'ok',
        condition: { field, [operator]: parsed.value } as Condition,
      }
}
