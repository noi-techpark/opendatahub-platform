import { isMap } from 'yaml'
import {
  FlowEditError,
  assertEditable,
  nodeAt,
  requireStep,
  type FlowDoc,
  type Path,
} from './document.ts'
import { guardDependencies, requireInteger } from './guard.ts'
import {
  BOUNDS,
  IDENT_PATTERN,
  MAX_FOREACH_NAME,
  REFERENCE_ROOTS,
} from './limits.ts'
import { exactRef } from './ref.ts'
import { commit, removeEntry, setEntry, setFields } from './patch.ts'
import { FLOW_KEY_ORDER, STEP_KEY_ORDER } from './render.ts'
import { flowSay } from './say.ts'
import type {
  FlowConcurrency,
  ForEach,
  RetryPolicy,
  StepResources,
} from './types.ts'

const RETRY_ORDER = ['maxAttempts', 'backoffSeconds'] as const
const RESOURCE_ORDER = [
  'memoryMB',
  'cpuSeconds',
  'processes',
  'outputMB',
] as const
const FOREACH_ORDER = ['items', 'as', 'maxParallel', 'maxItems'] as const
const CONCURRENCY_ORDER = ['runs', 'steps'] as const

// Sets the mapping under `key`, or removes it for null. A mapping that exists keeps the keys it
// has in the file and style it was written in; only keys that differ are touched.
function setObject(
  flow: FlowDoc,
  owner: Path,
  key: string,
  value: Record<string, unknown> | null,
  ownerOrder: readonly string[],
  fieldOrder: readonly string[],
): FlowDoc {
  if (
    value === null ||
    Object.values(value).every((item) => item === undefined)
  ) {
    return commit(flow, removeEntry(flow, owner, key))
  }
  const path = [...owner, key]
  const node = nodeAt(flow, path)
  if (!isMap(node)) {
    return commit(flow, setEntry(flow, owner, key, value, ownerOrder))
  }
  const fields: Record<string, unknown> = {}
  for (const item of node.items) {
    fields[String((item.key as { value: unknown }).value)] = undefined
  }
  for (const name of fieldOrder) {
    if (name in value || name in fields) {
      fields[name] = value[name]
    }
  }
  return setFields(flow, path, fields, fieldOrder)
}

function stepPath(flow: FlowDoc, id: string): Path {
  return ['steps', requireStep(flow, id)]
}

// Marks the step as one that runs after every other step has ended; false drops the key.
export function setFinally(
  flow: FlowDoc,
  stepName: string,
  isFinally: boolean,
): FlowDoc {
  assertEditable(flow)
  const path = stepPath(flow, stepName)
  const next = isFinally
    ? setFields(flow, path, { finally: true }, STEP_KEY_ORDER)
    : commit(flow, removeEntry(flow, path, 'finally'))
  return guardDependencies(flow, next)
}

export function setRetry(
  flow: FlowDoc,
  stepName: string,
  retry: RetryPolicy | null,
): FlowDoc {
  assertEditable(flow)
  const path = stepPath(flow, stepName)
  if (retry === null) {
    return setObject(flow, path, 'retry', null, STEP_KEY_ORDER, RETRY_ORDER)
  }
  requireInteger('maxAttempts', retry.maxAttempts, BOUNDS.retryMaxAttempts)
  requireInteger(
    'backoffSeconds',
    retry.backoffSeconds,
    BOUNDS.retryBackoffSeconds,
  )
  return setObject(
    flow,
    path,
    'retry',
    { ...retry },
    STEP_KEY_ORDER,
    RETRY_ORDER,
  )
}

// Sets the step's forEach, or drops it for null. `items` is exactly one reference to a list.
export function setForEach(
  flow: FlowDoc,
  stepName: string,
  forEach: ForEach | null,
): FlowDoc {
  assertEditable(flow)
  const path = stepPath(flow, stepName)
  if (forEach === null) {
    return setObject(flow, path, 'forEach', null, STEP_KEY_ORDER, FOREACH_ORDER)
  }
  if (
    !IDENT_PATTERN.test(forEach.as) ||
    [...forEach.as].length > MAX_FOREACH_NAME ||
    (REFERENCE_ROOTS as readonly string[]).includes(forEach.as)
  ) {
    throw new FlowEditError(
      'invalid',
      `as must be a name of at most ${MAX_FOREACH_NAME} letters, digits and underscores that starts with a letter and is not ${REFERENCE_ROOTS.join(', ')}`,
      flowSay('forEachAsInvalid', {
        max: MAX_FOREACH_NAME,
        roots: REFERENCE_ROOTS.join(', '),
      }),
    )
  }
  if (exactRef(forEach.items) === null) {
    throw new FlowEditError(
      'invalid',
      'items must be exactly one reference to a list, such as ${steps.discover.outputs.feeds}',
      flowSay('forEachItemsNotRef', {
        example: '${steps.discover.outputs.feeds}',
      }),
    )
  }
  if (forEach.maxParallel !== undefined) {
    requireInteger(
      'maxParallel',
      forEach.maxParallel,
      BOUNDS.forEachMaxParallel,
    )
  }
  if (forEach.maxItems !== undefined) {
    requireInteger('maxItems', forEach.maxItems, BOUNDS.forEachMaxItems)
  }
  const next = setObject(
    flow,
    path,
    'forEach',
    { ...forEach },
    STEP_KEY_ORDER,
    FOREACH_ORDER,
  )
  return guardDependencies(flow, next)
}

export function setTimeoutSeconds(
  flow: FlowDoc,
  stepName: string,
  seconds: number | null,
): FlowDoc {
  assertEditable(flow)
  const path = stepPath(flow, stepName)
  if (seconds === null) {
    return commit(flow, removeEntry(flow, path, 'timeoutSeconds'))
  }
  requireInteger('timeoutSeconds', seconds, BOUNDS.timeoutSeconds)
  return setFields(flow, path, { timeoutSeconds: seconds }, STEP_KEY_ORDER)
}

export function setResources(
  flow: FlowDoc,
  stepName: string,
  resources: StepResources | null,
): FlowDoc {
  assertEditable(flow)
  const path = stepPath(flow, stepName)
  if (resources === null) {
    return setObject(
      flow,
      path,
      'resources',
      null,
      STEP_KEY_ORDER,
      RESOURCE_ORDER,
    )
  }
  for (const name of RESOURCE_ORDER) {
    const value = resources[name]
    if (value !== undefined) {
      requireInteger(name, value, BOUNDS[name])
    }
  }
  return setObject(
    flow,
    path,
    'resources',
    { ...resources },
    STEP_KEY_ORDER,
    RESOURCE_ORDER,
  )
}

export function setConcurrency(
  flow: FlowDoc,
  concurrency: FlowConcurrency | null,
): FlowDoc {
  assertEditable(flow)
  if (concurrency === null) {
    return setObject(
      flow,
      [],
      'concurrency',
      null,
      FLOW_KEY_ORDER,
      CONCURRENCY_ORDER,
    )
  }
  if (concurrency.runs !== undefined) {
    requireInteger('runs', concurrency.runs, BOUNDS.concurrencyRuns)
  }
  if (concurrency.steps !== undefined) {
    requireInteger('steps', concurrency.steps, BOUNDS.concurrencySteps)
  }
  return setObject(
    flow,
    [],
    'concurrency',
    { ...concurrency },
    FLOW_KEY_ORDER,
    CONCURRENCY_ORDER,
  )
}

// The name of a flow that is not stored yet; a stored flow keeps its name.
export function setName(flow: FlowDoc, name: string): FlowDoc {
  assertEditable(flow)
  return setFields(flow, [], { name: name.trim() }, FLOW_KEY_ORDER)
}

export function setDescription(
  flow: FlowDoc,
  description: string | null,
): FlowDoc {
  assertEditable(flow)
  if (description === null || description === '') {
    return commit(flow, removeEntry(flow, [], 'description'))
  }
  return setFields(flow, [], { description }, FLOW_KEY_ORDER)
}

export const SLICES = [
  'archive',
  'content',
  'gbfs',
  'gtfs',
  'gtfs-rt',
  'netex',
  'siri',
  'timeseries',
] as const

// The enhancement slice the flow owns; absent, it is the flow's name.
export function setSlice(flow: FlowDoc, slice: string | null): FlowDoc {
  assertEditable(flow)
  if (slice === null || slice === '') {
    return commit(flow, removeEntry(flow, [], 'slice'))
  }
  if (!(SLICES as readonly string[]).includes(slice)) {
    throw new FlowEditError(
      'invalid',
      `slice must be one of ${SLICES.join(', ')}`,
      flowSay('sliceInvalid', { slices: SLICES.join(', ') }),
    )
  }
  return setFields(flow, [], { slice }, FLOW_KEY_ORDER)
}
