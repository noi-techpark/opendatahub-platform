import { isMap, isNode, isScalar, isSeq, type Node, type Scalar } from 'yaml'
import {
  FlowEditError,
  assertEditable,
  nodeAt,
  requireStep,
  stepIndex,
  type FlowDoc,
  type Path,
} from './document.ts'
import { buildGraph } from './graph.ts'
import { guardDependencies } from './guard.ts'
import { dropLayoutNode, layoutOf, setLayout, type Point } from './layout.ts'
import { MAX_STEPS, MAX_STEP_NAME, STEP_ID_PATTERN } from './limits.ts'
import {
  columnOf,
  commit,
  contentEnd,
  indentOfLine,
  insertLinesAfter,
  lineStartOf,
  rangeOf,
  removeEntry,
  removeItem,
  seqAt,
  setEntry,
  type Patch,
} from './patch.ts'
import {
  STEP_KEY_ORDER,
  inOrder,
  mappingLines,
  renderInline,
} from './render.ts'
import { flowSay } from './say.ts'
import type { EditMessage } from './message.ts'
import type { NewStep } from './types.ts'

const kinds = ['builtin', 'go', 'script']

function invalid(message: string, say: EditMessage): FlowEditError {
  return new FlowEditError('invalid', message, say)
}

export function validateStepId(flow: FlowDoc, id: string): void {
  if (!STEP_ID_PATTERN.test(id) || id.length > 64) {
    throw invalid(
      `step id "${id}" must be lower-case kebab-case and start with a letter`,
      flowSay('stepIdInvalid', { id }),
    )
  }
  if (flow.graph.has(id)) {
    throw new FlowEditError(
      'duplicate',
      `the flow already has a step "${id}"`,
      flowSay('stepDuplicate', { id }),
    )
  }
}

function validateNewStep(flow: FlowDoc, step: NewStep): void {
  validateStepId(flow, step.id)
  if (!kinds.includes(step.kind)) {
    throw invalid(
      `kind must be one of ${kinds.join(', ')}`,
      flowSay('kindInvalid', { kinds: kinds.join(', ') }),
    )
  }
  if (step.uses.trim() === '') {
    throw invalid('uses must not be empty', flowSay('usesEmpty'))
  }
  if (step.name !== undefined && [...step.name].length > MAX_STEP_NAME) {
    throw invalid(
      `name is longer than ${MAX_STEP_NAME} characters`,
      flowSay('nameTooLong', { max: MAX_STEP_NAME }),
    )
  }
  if (flow.graph.steps.length >= MAX_STEPS) {
    throw invalid(
      `a flow has at most ${MAX_STEPS} steps`,
      flowSay('tooManySteps', { max: MAX_STEPS }),
    )
  }
}

// The step after which a new step belongs: the last of its dependencies in file order, or the
// last step of the flow when it depends on none.
function insertionAnchor(flow: FlowDoc, step: NewStep): string {
  const existing = (flow.definition?.steps as unknown[] | undefined) ?? []
  const probe = buildGraph({ steps: [...existing, step] })
  let anchor = flow.graph.steps[flow.graph.steps.length - 1]
  let latest = -1
  for (const dependency of probe.dependencies(step.id)) {
    const index = stepIndex(flow, dependency)
    if (dependency !== step.id && index > latest) {
      latest = index
      anchor = dependency
    }
  }
  return latest >= 0 ? anchor! : flow.graph.steps[flow.graph.steps.length - 1]!
}

function stepLines(
  step: NewStep,
  dashColumn: number,
  keyColumn: number,
): string[] {
  const body = mappingLines(
    inOrder(step as unknown as Record<string, unknown>, STEP_KEY_ORDER),
    keyColumn,
  )
  const dash =
    ' '.repeat(dashColumn) + '-' + ' '.repeat(keyColumn - dashColumn - 1)
  return [dash + body[0]!.slice(keyColumn), ...body.slice(1)]
}

// Adds a step to the file after `options.after`, or after the last step it depends on. With a
// `position` the step also gets its place on the canvas.
export function addStep(
  flow: FlowDoc,
  step: NewStep,
  options: { after?: string; position?: Point } = {},
): FlowDoc {
  assertEditable(flow)
  validateNewStep(flow, step)
  const seq = seqAt(flow, ['steps'])
  if (seq.flow || seq.items.length === 0) {
    throw new FlowEditError(
      'unsupported',
      'the steps must be a block list',
      flowSay('stepsNotBlockList'),
    )
  }
  const anchor = options.after ?? insertionAnchor(flow, step)
  const index = requireStep(flow, anchor)
  const text = flow.text
  const first = seq.items[0] as Node
  const firstLine = lineStartOf(text, rangeOf(first)[0])
  const lines = stepLines(
    step,
    indentOfLine(text, firstLine),
    columnOf(text, rangeOf(first)[0]),
  )
  const patch = insertLinesAfter(
    flow,
    contentEnd(text, seq.items[index] as Node),
    lines,
  )
  const added = guardDependencies(flow, commit(flow, [patch]))
  return options.position
    ? setLayout(added, { nodes: { [step.id]: options.position } })
    : added
}

// Removes a step with the comments directly above it and every `after` entry naming it. A
// reference to its outputs elsewhere stays and shows up as a validation problem.
export function removeStep(flow: FlowDoc, id: string): FlowDoc {
  assertEditable(flow)
  requireStep(flow, id)
  if (flow.graph.steps.length === 1) {
    throw invalid('a flow needs at least one step', flowSay('needsOneStep'))
  }
  let current = flow
  for (;;) {
    const found = afterEntry(current, id)
    if (!found) {
      break
    }
    current = commit(
      current,
      removeItem(current, ['steps', found.step, 'after'], found.index),
    )
  }
  current = dropLayoutNode(current, id)
  return commit(current, removeItem(current, ['steps'], stepIndex(current, id)))
}

function afterEntry(
  flow: FlowDoc,
  id: string,
): { step: number; index: number } | null {
  const steps = (flow.definition?.steps as unknown[] | undefined) ?? []
  for (let i = 0; i < steps.length; i++) {
    const after = (steps[i] as Record<string, unknown> | null)?.after
    if (Array.isArray(after)) {
      const index = after.indexOf(id)
      if (index >= 0) {
        return { step: i, index }
      }
    }
  }
  return null
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function stringScalars(node: unknown, found: Scalar[]): void {
  if (isScalar(node)) {
    if (typeof node.value === 'string') {
      found.push(node)
    }
    return
  }
  if (isMap(node)) {
    for (const pair of node.items) {
      stringScalars(pair.value, found)
    }
  } else if (isSeq(node)) {
    for (const item of node.items) {
      stringScalars(item, found)
    }
  }
}

interface RefScalars {
  templates: Scalar[]
  fields: Scalar[]
}

// The scalars of every step that may hold references: `with` leaves (templates) and condition
// fields (bare paths).
export function referenceScalars(flow: FlowDoc): RefScalars {
  const result: RefScalars = { templates: [], fields: [] }
  const steps = seqAt(flow, ['steps'])
  for (const step of steps.items) {
    if (!isMap(step)) {
      continue
    }
    for (const pair of step.items) {
      const key = isScalar(pair.key) ? pair.key.value : null
      if (key === 'with') {
        stringScalars(pair.value, result.templates)
      } else if (key === 'forEach' && isMap(pair.value)) {
        for (const inner of pair.value.items) {
          if (isScalar(inner.key) && inner.key.value === 'items') {
            stringScalars(inner.value, result.templates)
          }
        }
      } else if ((key === 'when' || key === 'stopIf') && isSeq(pair.value)) {
        for (const condition of pair.value.items) {
          if (!isMap(condition)) {
            continue
          }
          for (const inner of condition.items) {
            if (isScalar(inner.key) && inner.key.value === 'field') {
              stringScalars(inner.value, result.fields)
            }
          }
        }
      }
    }
  }
  return result
}

// Patches that point every reference rooted at `root.<oldName>` at `newName`.
export function renameReferencePatches(
  flow: FlowDoc,
  root: 'steps' | 'params',
  oldName: string,
  newName: string,
): Patch[] {
  const old = escapeRegExp(oldName)
  const template = new RegExp(`(\\$\\{\\s*${root}\\.)${old}(?=[.}\\s])`, 'g')
  const field = new RegExp(`^(\\s*["']?\\s*${root}\\.)${old}(?=[.\\s"']|$)`)
  const { templates, fields } = referenceScalars(flow)
  const patches: Patch[] = []
  const rewrite = (scalar: Scalar, pattern: RegExp): void => {
    const [start] = rangeOf(scalar)
    const end = contentEnd(flow.text, scalar)
    const raw = flow.text.slice(start, end)
    const next = raw.replace(pattern, (_, head: string) => head + newName)
    if (next !== raw) {
      patches.push({ start, end, text: next })
    }
  }
  templates.forEach((scalar) => rewrite(scalar, template))
  fields.forEach((scalar) => rewrite(scalar, field))
  return patches
}

// Renames a step and every reference to it: `after`, `with`, `when`, `stopIf`.
export function renameStep(flow: FlowDoc, id: string, newId: string): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, id)
  if (newId === id) {
    return flow
  }
  validateStepId(flow, newId)
  const patches = renameReferencePatches(flow, 'steps', id, newId)
  const idNode = nodeAt(flow, ['steps', index, 'id'])
  patches.push({
    start: rangeOf(idNode as Node)[0],
    end: contentEnd(flow.text, idNode as Node),
    text: renderInline(newId, false),
  })
  if (id in layoutOf(flow).nodes) {
    const key = nodeAt(flow, ['layout', 'nodes'])
    const pair = isMap(key)
      ? key.items.find((item) => isScalar(item.key) && item.key.value === id)
      : undefined
    if (pair && isNode(pair.key)) {
      patches.push({
        start: rangeOf(pair.key)[0],
        end: contentEnd(flow.text, pair.key),
        text: renderInline(newId, false),
      })
    }
  }
  const steps = (flow.definition?.steps as unknown[] | undefined) ?? []
  steps.forEach((step, i) => {
    const after = (step as Record<string, unknown> | null)?.after
    if (!Array.isArray(after)) {
      return
    }
    after.forEach((entry, j) => {
      const node = nodeAt(flow, ['steps', i, 'after', j])
      if (entry === id && node) {
        patches.push({
          start: rangeOf(node)[0],
          end: contentEnd(flow.text, node),
          text: renderInline(newId, false),
        })
      }
    })
  })
  return commit(flow, patches)
}

// Sets or clears the step's own text fields.
export function updateStep(
  flow: FlowDoc,
  id: string,
  fields: { name?: string | null; kind?: NewStep['kind']; uses?: string },
): FlowDoc {
  assertEditable(flow)
  const index = requireStep(flow, id)
  const path: Path = ['steps', index]
  let current = flow
  if (fields.name !== undefined) {
    if (fields.name === null || fields.name === '') {
      current = commit(current, removeEntry(current, path, 'name'))
    } else {
      if ([...fields.name].length > MAX_STEP_NAME) {
        throw invalid(
          `name is longer than ${MAX_STEP_NAME} characters`,
          flowSay('nameTooLong', { max: MAX_STEP_NAME }),
        )
      }
      current = commit(
        current,
        setEntry(current, path, 'name', fields.name, STEP_KEY_ORDER),
      )
    }
  }
  if (fields.kind !== undefined) {
    if (!kinds.includes(fields.kind)) {
      throw invalid(
        `kind must be one of ${kinds.join(', ')}`,
        flowSay('kindInvalid', { kinds: kinds.join(', ') }),
      )
    }
    current = commit(
      current,
      setEntry(current, path, 'kind', fields.kind, STEP_KEY_ORDER),
    )
  }
  if (fields.uses !== undefined) {
    if (fields.uses.trim() === '') {
      throw invalid('uses must not be empty', flowSay('usesEmpty'))
    }
    current = commit(
      current,
      setEntry(current, path, 'uses', fields.uses, STEP_KEY_ORDER),
    )
  }
  return current
}

export interface StepLines {
  start: number
  end: number
}

// First and last line (1-based) the step occupies.
export function stepLocation(flow: FlowDoc, id: string): StepLines | null {
  const index = stepIndex(flow, id)
  const node = index < 0 ? null : nodeAt(flow, ['steps', index])
  if (!node?.range) {
    return null
  }
  const start = flow.lines.linePos(node.range[0]).line
  const end = flow.lines.linePos(
    Math.max(node.range[0], contentEnd(flow.text, node) - 1),
  ).line
  return { start, end }
}
