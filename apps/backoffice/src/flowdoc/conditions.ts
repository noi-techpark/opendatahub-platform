import {
  FlowEditError,
  assertEditable,
  requireStep,
  type FlowDoc,
} from './document.ts'
import { guardDependencies } from './guard.ts'
import { commit, addItem, removeItem, replaceItem, syncItems } from './patch.ts'
import { STEP_KEY_ORDER } from './render.ts'
import { flowSay } from './say.ts'
import type { EditMessage } from './message.ts'
import type { Condition, ConditionList } from './types.ts'

export const CONDITION_OPERATORS = [
  'equals',
  'notEquals',
  'in',
  'notIn',
  'exists',
  'greaterThan',
  'lessThan',
] as const

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number]

function invalid(message: string, say: EditMessage): FlowEditError {
  return new FlowEditError('invalid', message, say)
}

export function operatorOf(condition: Condition): ConditionOperator | null {
  const present = CONDITION_OPERATORS.filter(
    (operator) => condition[operator] !== undefined,
  )
  return present.length === 1 ? present[0]! : null
}

// Checks a condition the way the engine does and returns it with `field` first.
export function normalizeCondition(condition: Condition): Condition {
  if (typeof condition.field !== 'string' || condition.field.trim() === '') {
    throw invalid('a condition needs a field', flowSay('conditionNeedsField'))
  }
  const present = CONDITION_OPERATORS.filter(
    (operator) => condition[operator] !== undefined,
  )
  if (present.length !== 1) {
    throw invalid(
      `a condition has exactly one operator (${CONDITION_OPERATORS.join(', ')}), found ${present.length}`,
      flowSay('conditionOneOperator', {
        operators: CONDITION_OPERATORS.join(', '),
        count: present.length,
      }),
    )
  }
  const operator = present[0]
  const value = condition[operator!]
  switch (operator) {
    case 'equals':
    case 'notEquals':
      if (value === null) {
        throw invalid(
          `${operator} cannot compare with null; use exists`,
          flowSay('operatorNotNull', { operator }),
        )
      }
      break
    case 'in':
    case 'notIn':
      if (!Array.isArray(value) || value.some((item) => item === null)) {
        throw invalid(
          `${operator} needs a list without null; use exists`,
          flowSay('operatorNeedsList', { operator }),
        )
      }
      break
    case 'exists':
      if (typeof value !== 'boolean') {
        throw invalid('exists must be true or false', flowSay('existsBoolean'))
      }
      break
    case 'greaterThan':
    case 'lessThan':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw invalid(
          `${operator} must be a number`,
          flowSay('operatorNeedsNumber', { operator }),
        )
      }
      break
  }
  return { field: condition.field, [operator!]: value } as unknown as Condition
}

function conditionsOf(
  flow: FlowDoc,
  index: number,
  list: ConditionList,
): Condition[] {
  const steps = flow.definition?.steps as Record<string, unknown>[]
  const value = steps[index]![list]
  return Array.isArray(value) ? (value as Condition[]) : []
}

// Replaces a step's `when` or `stopIf` list; entries that did not change are left untouched.
export function setConditions(
  flow: FlowDoc,
  stepName: string,
  list: ConditionList,
  conditions: Condition[],
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  const normalized = conditions.map(normalizeCondition)
  const next = syncItems(flow, ['steps', index, list], normalized, {
    map: ['steps', index],
    key: list,
    order: STEP_KEY_ORDER,
  })
  return guardDependencies(flow, next)
}

export function addCondition(
  flow: FlowDoc,
  stepName: string,
  list: ConditionList,
  condition: Condition,
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  const current = conditionsOf(flow, index, list)
  return setConditions(flow, stepName, list, [...current, condition])
}

export function updateCondition(
  flow: FlowDoc,
  stepName: string,
  list: ConditionList,
  position: number,
  condition: Condition,
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  const current = conditionsOf(flow, index, list)
  if (position < 0 || position >= current.length) {
    throw new FlowEditError(
      'not-found',
      `${list} has no condition ${position}`,
      flowSay('noCondition', { list, position }),
    )
  }
  const normalized = normalizeCondition(condition)
  const next = commit(
    flow,
    replaceItem(flow, ['steps', index, list], position, normalized),
  )
  return guardDependencies(flow, next)
}

export function removeCondition(
  flow: FlowDoc,
  stepName: string,
  list: ConditionList,
  position: number,
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  if (position < 0 || position >= conditionsOf(flow, index, list).length) {
    throw new FlowEditError(
      'not-found',
      `${list} has no condition ${position}`,
      flowSay('noCondition', { list, position }),
    )
  }
  return commit(flow, removeItem(flow, ['steps', index, list], position))
}

export function insertCondition(
  flow: FlowDoc,
  stepName: string,
  list: ConditionList,
  position: number,
  condition: Condition,
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  const current = conditionsOf(flow, index, list)
  if (current.length === 0) {
    return setConditions(flow, stepName, list, [condition])
  }
  const normalized = normalizeCondition(condition)
  const next = commit(
    flow,
    addItem(flow, ['steps', index, list], normalized, position),
  )
  return guardDependencies(flow, next)
}
