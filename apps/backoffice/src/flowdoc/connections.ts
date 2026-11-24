import { isMap } from 'yaml'
import {
  FlowEditError,
  assertEditable,
  nodeAt,
  requireStep,
  type FlowDoc,
  type Path,
} from './document.ts'
import { scanUses, stepId, useRefs, type UseKind } from './graph.ts'
import { guardDependencies } from './guard.ts'
import {
  commit,
  removeEntry,
  removeItem,
  setEntry,
  syncItems,
} from './patch.ts'
import { parseRef, exactRef, refPath, RefError, type Ref } from './ref.ts'
import { STEP_KEY_ORDER } from './render.ts'
import { flowSay } from './say.ts'
import type { InputValue } from './types.ts'

function inputValue(value: InputValue): unknown {
  if ('ref' in value) {
    try {
      return `\${${refPath(parseRef(value.ref))}}`
    } catch (error) {
      throw new FlowEditError(
        'invalid',
        (error as Error).message,
        error instanceof RefError ? error.say : undefined,
      )
    }
  }
  return value.literal
}

function stepRecord(flow: FlowDoc, index: number): Record<string, unknown> {
  const steps = flow.definition?.steps as unknown[]
  return steps[index] as Record<string, unknown>
}

// Sets one input of a step to a literal or to a reference. A reference is quoted when the
// `with` mapping is written in flow style, where `${` is not valid unquoted.
export function setInput(
  flow: FlowDoc,
  stepName: string,
  input: string,
  value: InputValue,
): FlowDoc {
  assertEditable(flow)
  if (input.trim() === '') {
    throw new FlowEditError(
      'invalid',
      'an input needs a name',
      flowSay('inputNeedsName'),
    )
  }
  const index = requireStep(flow, stepName)
  const stepPath: Path = ['steps', index]
  const raw = inputValue(value)
  const withNode = nodeAt(flow, [...stepPath, 'with'])
  const patches = isMap(withNode)
    ? setEntry(flow, [...stepPath, 'with'], input, raw)
    : setEntry(flow, stepPath, 'with', { [input]: raw }, STEP_KEY_ORDER)
  return guardDependencies(flow, commit(flow, patches))
}

export function removeInput(
  flow: FlowDoc,
  stepName: string,
  input: string,
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, stepName)
  if (!isMap(nodeAt(flow, ['steps', index, 'with']))) {
    return flow
  }
  return commit(flow, removeEntry(flow, ['steps', index, 'with'], input))
}

export interface Connection {
  from: string
  to: string
  // The input of `to` that receives the output; without one the step only waits (`after`).
  input?: string
  // The output of `from` that is connected; required with an input.
  output?: string
}

// Connects two steps: as a reference into an input of `to`, or as an `after` entry. A
// connection that would close a dependency loop is refused with the cycle named.
export function connect(flow: FlowDoc, connection: Connection): FlowDoc {
  assertEditable(flow)
  requireStep(flow, connection.from)
  const index = requireStep(flow, connection.to)
  if (connection.input !== undefined) {
    if (!connection.output) {
      throw new FlowEditError(
        'invalid',
        'an input connection needs the output name',
        flowSay('connectionNeedsOutput'),
      )
    }
    return setInput(flow, connection.to, connection.input, {
      ref: `steps.${connection.from}.outputs.${connection.output}`,
    })
  }
  if (flow.graph.dependencies(connection.to).includes(connection.from)) {
    return flow
  }
  const stepPath: Path = ['steps', index]
  const existing = stepRecord(flow, index).after
  const after = Array.isArray(existing)
    ? [...existing, connection.from]
    : [connection.from]
  const next = syncItems(flow, [...stepPath, 'after'], after, {
    map: stepPath,
    key: 'after',
    order: STEP_KEY_ORDER,
  })
  return guardDependencies(flow, next)
}

export interface Disconnection {
  from: string
  to: string
  input?: string
  via?: string
}

// Drops the `after` entries of `to` that name `from` and leaves every reference alone.
export function removeAfter(flow: FlowDoc, from: string, to: string): FlowDoc {
  assertEditable(flow)
  requireStep(flow, from)
  const index = requireStep(flow, to)
  let current = flow
  for (;;) {
    const after = stepRecord(current, index).after
    const position = Array.isArray(after) ? after.indexOf(from) : -1
    if (position < 0) {
      return current
    }
    current = commit(
      current,
      removeItem(current, ['steps', index, 'after'], position),
    )
  }
}

function exactlyRefersTo(value: unknown, from: string): boolean {
  if (typeof value !== 'string') {
    return false
  }
  const ref = exactRef(value)
  return ref !== null && ref.parts[0] === 'steps' && ref.parts[1] === from
}

// Removes the dependency of `to` on `from`: its `after` entries and every input that is exactly
// a reference to it (all of them, or just the named input). Dependencies held by a condition or
// text that merely contains a reference cannot be dropped here; they are reported so the caller
// can ask the author.
export function disconnect(
  flow: FlowDoc,
  disconnection: Disconnection,
): FlowDoc {
  assertEditable(flow)
  const { from, to, input, via } = disconnection
  requireStep(flow, from)
  const index = requireStep(flow, to)
  let current = flow
  if (input === undefined && via === undefined) {
    for (;;) {
      const after = stepRecord(current, index).after
      const position = Array.isArray(after) ? after.indexOf(from) : -1
      if (position < 0) {
        break
      }
      current = commit(
        current,
        removeItem(current, ['steps', index, 'after'], position),
      )
    }
  }
  const inputs = new Set<string>()
  for (const source of flow.graph.sources) {
    const matches =
      source.from === from &&
      source.to === to &&
      source.kind === 'with' &&
      source.top &&
      (input === undefined || source.input === input) &&
      (via === undefined || source.via === via)
    if (matches) {
      inputs.add(source.input)
    }
  }
  if (input !== undefined && !inputs.has(input)) {
    throw new FlowEditError(
      'invalid',
      `input "${input}" is not a plain reference to step "${from}"`,
      flowSay('inputNotPlainRef', { input, from }),
    )
  }
  const withValues = stepRecord(current, index).with as
    Record<string, unknown> | undefined
  for (const name of inputs) {
    if (withValues && exactlyRefersTo(withValues[name], from)) {
      current = removeInput(current, to, name)
    } else if (input !== undefined) {
      throw new FlowEditError(
        'invalid',
        `input "${input}" holds more than a plain reference to step "${from}"`,
        flowSay('inputHoldsMore', { input, from }),
      )
    }
  }
  if (input === undefined && via === undefined) {
    const remaining = current.graph.sources.filter(
      (source) => source.from === from && source.to === to,
    )
    if (remaining.length > 0) {
      const paths = remaining.map((source) => source.path).join(', ')
      throw new FlowEditError(
        'referenced',
        `step "${to}" still depends on "${from}" at ${paths}`,
        flowSay('stepStillDepends', { to, from, paths }),
      )
    }
  }
  return current
}

// Why a connection is refused, or null when it is allowed.
export function connectionRefusal(
  flow: FlowDoc,
  connection: Connection,
): FlowEditError | null {
  try {
    connect(flow, connection)
    return null
  } catch (error) {
    if (error instanceof FlowEditError) {
      return error
    }
    throw error
  }
}

// The English reason a connection is refused, or null when it is allowed.
export function connectionProblem(
  flow: FlowDoc,
  connection: Connection,
): string | null {
  return connectionRefusal(flow, connection)?.message ?? null
}

export interface FlowReference {
  stepId: string
  path: string
  kind: UseKind
  input: string
  ref: Ref
}

// Every reference of the flow with the step that holds it, for pickers and delete warnings.
export function listReferences(flow: FlowDoc): FlowReference[] {
  const steps = (flow.definition?.steps as unknown[] | undefined) ?? []
  const result: FlowReference[] = []
  for (const use of scanUses(flow.definition)) {
    for (const ref of useRefs(use)) {
      result.push({
        stepId: stepId((steps[use.step] ?? {}) as Record<string, unknown>),
        path: use.path,
        kind: use.kind,
        input: use.input,
        ref,
      })
    }
  }
  return result
}
