import { isMap, isScalar } from 'yaml'
import {
  FlowEditError,
  assertEditable,
  nodeAt,
  type FlowDoc,
} from './document.ts'
import { IDENT_PATTERN } from './limits.ts'
import {
  commit,
  deepEqual,
  rangeOf,
  contentEnd,
  removeEntry,
  setEntry,
  setFields,
} from './patch.ts'
import { FLOW_KEY_ORDER, renderKey } from './render.ts'
import { flowSay } from './say.ts'
import type { EditMessage } from './message.ts'
import { renameReferencePatches } from './steps.ts'
import type { ParamSpec, ValueType } from './types.ts'

const PARAM_ORDER = ['type', 'default', 'enum', 'description'] as const
const PARAM_TYPES: ValueType[] = [
  'string',
  'integer',
  'number',
  'boolean',
  'list',
  'object',
]

function invalid(message: string, say: EditMessage): FlowEditError {
  return new FlowEditError('invalid', message, say)
}

function hasType(value: unknown, type: ValueType): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string'
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value)
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'list':
      return Array.isArray(value)
    case 'object':
      return (
        typeof value === 'object' && value !== null && !Array.isArray(value)
      )
    default:
      return false
  }
}

function describeType(value: unknown): string {
  if (value === null) {
    return 'null'
  }
  return Array.isArray(value) ? 'a list' : typeof value
}

function typeName(value: unknown): string {
  return Array.isArray(value) ? 'list' : describeType(value)
}

export function validateParam(name: string, spec: ParamSpec): void {
  if (!IDENT_PATTERN.test(name)) {
    throw invalid(
      `param name "${name}" must start with a letter and use letters, digits and underscores`,
      flowSay('paramNameInvalid', { name }),
    )
  }
  if (!PARAM_TYPES.includes(spec.type)) {
    throw invalid(
      `a param is one of ${PARAM_TYPES.join(', ')}, never a file`,
      flowSay('paramTypeInvalid', { types: PARAM_TYPES.join(', ') }),
    )
  }
  if (spec.default !== undefined && !hasType(spec.default, spec.type)) {
    throw invalid(
      `default must be of type ${spec.type}, found ${describeType(spec.default)}`,
      flowSay('defaultWrongType', {
        type: spec.type,
        found: typeName(spec.default),
      }),
    )
  }
  for (const item of spec.enum ?? []) {
    if (!hasType(item, spec.type)) {
      throw invalid(
        `enum value must be of type ${spec.type}, found ${describeType(item)}`,
        flowSay('enumWrongType', { type: spec.type, found: typeName(item) }),
      )
    }
  }
  if (
    spec.enum &&
    spec.default !== undefined &&
    !spec.enum.some((item) => deepEqual(item, spec.default))
  ) {
    throw invalid(
      'default is not one of the enum values',
      flowSay('defaultNotInEnum'),
    )
  }
}

// Adds a param or changes the one of that name; keys the file has beyond the spec are dropped.
export function setParam(
  flow: FlowDoc,
  name: string,
  spec: ParamSpec,
): FlowDoc {
  assertEditable(flow)
  validateParam(name, spec)
  const value = {
    type: spec.type,
    default: spec.default,
    enum: spec.enum,
    description: spec.description,
  }
  const existing = nodeAt(flow, ['params', name])
  if (!isMap(existing)) {
    const params = nodeAt(flow, ['params'])
    if (isMap(params)) {
      return commit(flow, setEntry(flow, ['params'], name, value, undefined))
    }
    return commit(
      flow,
      setEntry(flow, [], 'params', { [name]: value }, FLOW_KEY_ORDER),
    )
  }
  const fields: Record<string, unknown> = {}
  for (const item of existing.items) {
    fields[String((item.key as { value: unknown }).value)] = undefined
  }
  for (const key of PARAM_ORDER) {
    fields[key] = value[key]
  }
  return setFields(flow, ['params', name], fields, PARAM_ORDER)
}

export function removeParam(flow: FlowDoc, name: string): FlowDoc {
  assertEditable(flow)
  if (!isMap(nodeAt(flow, ['params', name]))) {
    throw new FlowEditError(
      'not-found',
      `the flow has no param "${name}"`,
      flowSay('noParam', { name }),
    )
  }
  return commit(flow, removeEntry(flow, ['params'], name))
}

// Renames a param and every `${params.<name>}` and condition field that uses it.
export function renameParam(
  flow: FlowDoc,
  name: string,
  newName: string,
): FlowDoc {
  assertEditable(flow)
  const params = nodeAt(flow, ['params'])
  if (
    !isMap(params) ||
    !params.items.some((pair) => isScalar(pair.key) && pair.key.value === name)
  ) {
    throw new FlowEditError(
      'not-found',
      `the flow has no param "${name}"`,
      flowSay('noParam', { name }),
    )
  }
  if (newName === name) {
    return flow
  }
  if (!IDENT_PATTERN.test(newName)) {
    throw invalid(
      `param name "${newName}" must start with a letter and use letters, digits and underscores`,
      flowSay('paramNameInvalid', { name: newName }),
    )
  }
  if (
    params.items.some(
      (pair) => isScalar(pair.key) && pair.key.value === newName,
    )
  ) {
    throw new FlowEditError(
      'duplicate',
      `the flow already has a param "${newName}"`,
      flowSay('paramDuplicate', { name: newName }),
    )
  }
  const patches = renameReferencePatches(flow, 'params', name, newName)
  const pair = params.items.find(
    (item) => isScalar(item.key) && item.key.value === name,
  )
  const key = pair!.key as Parameters<typeof rangeOf>[0]
  patches.push({
    start: rangeOf(key)[0],
    end: contentEnd(flow.text, key),
    text: renderKey(newName),
  })
  return commit(flow, patches)
}
