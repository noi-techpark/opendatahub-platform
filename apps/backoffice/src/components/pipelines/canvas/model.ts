import {
  DEFAULT_FOREACH_ITEMS,
  DEFAULT_FOREACH_PARALLEL,
  exactRef,
  operatorOf,
  refPath,
  type Condition,
  type FlowDoc,
  type ValueType,
} from '../../../flowdoc/index.ts'
import type { StepRunSummary } from '../../../composables/engine-types.ts'
import { humanName } from '../words.ts'
import type { MessageKey } from '@opendatahub/i18n'
import type { EditMessage, Translate } from '../../../flowdoc/index.ts'
import { sourceWords } from './reference-words.ts'
import type {
  CanvasEdge,
  CanvasForEach,
  CanvasModel,
  CanvasNode,
  CanvasPort,
  CanvasRow,
  CanvasTrigger,
  CanvasWire,
  EdgeReason,
  StepArea,
  StepType,
  TriggerSummary,
} from './types.ts'

export const NODE_WIDTH = 270
export const NODE_HEIGHT = 76
export const HEAD_HEIGHT = 60
export const ROW_HEIGHT = 30
export const ROW_TALL_HEIGHT = 46
export const MORE_HEIGHT = 28
export const NODE_PADDING = 8

// The run-order sockets in the header of a node; the typed sockets are `in:<input>` and `out:<output>`.
export const IN_HANDLE = 'in'
export const OUT_HANDLE = 'out'
export const IN_PREFIX = 'in:'
export const OUT_PREFIX = 'out:'

export function inHandle(input: string): string {
  return `${IN_PREFIX}${input}`
}

export function outHandle(output: string): string {
  return `${OUT_PREFIX}${output}`
}

// The port a handle id names, or null for a run-order socket.
export function portOfHandle(handle: string | null | undefined) {
  if (handle?.startsWith(IN_PREFIX)) {
    return { side: 'in' as const, name: handle.slice(IN_PREFIX.length) }
  }
  if (handle?.startsWith(OUT_PREFIX)) {
    return { side: 'out' as const, name: handle.slice(OUT_PREFIX.length) }
  }
  return null
}
export const TRIGGER_ID = '@trigger'
export const TRIGGER_WIDTH = 260
export const TRIGGER_HEIGHT = 88

type Loose = Record<string, unknown>

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function rawSteps(flow: FlowDoc): Map<string, Loose> {
  const found = new Map<string, Loose>()
  const steps = flow.definition?.steps
  if (!Array.isArray(steps)) {
    return found
  }
  for (const step of steps) {
    const id = isObject(step) ? text(step.id) : ''
    if (isObject(step) && id !== '' && !found.has(id)) {
      found.set(id, step)
    }
  }
  return found
}

const operatorKeys: Record<string, MessageKey> = {
  equals: 'backoffice.pipelines.canvas.condition.equals',
  notEquals: 'backoffice.pipelines.canvas.condition.notEquals',
  in: 'backoffice.pipelines.canvas.condition.in',
  notIn: 'backoffice.pipelines.canvas.condition.notIn',
  greaterThan: 'backoffice.pipelines.canvas.condition.greaterThan',
  lessThan: 'backoffice.pipelines.canvas.condition.lessThan',
}

function valueText(value: unknown): string {
  return Array.isArray(value) ? value.map(valueText).join(', ') : String(value)
}

export function describeCondition(t: Translate, condition: Condition): string {
  const field = text(condition.field)
  const operator = operatorOf(condition)
  if (operator === null) {
    return field
  }
  if (operator === 'exists') {
    return t(
      condition.exists === false
        ? 'backoffice.pipelines.canvas.condition.missing'
        : 'backoffice.pipelines.canvas.condition.exists',
      { field },
    )
  }
  return t(operatorKeys[operator]!, {
    field,
    value: valueText(condition[operator]),
  })
}

function conditions(step: Loose, key: 'when' | 'stopIf'): Condition[] {
  const list = step[key]
  if (!Array.isArray(list)) {
    return []
  }
  return list.filter(isObject) as Condition[]
}

// `name@3` pins a script revision; the registry and the script list know the bare name.
export function scriptName(uses: string): string {
  return uses.split('@')[0]!
}

function literalText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

interface Holding {
  set: boolean
  wired: boolean
  mapped?: string
  value?: string
}

// What a step's `with` entry holds: a step's output (a wire), another reference, or a value.
function holding(given: Loose, name: string): Holding {
  if (!(name in given)) {
    return { set: false, wired: false }
  }
  const raw = given[name]
  const ref = typeof raw === 'string' ? exactRef(raw) : null
  if (!ref) {
    return { set: true, wired: false, value: literalText(raw) }
  }
  const path = refPath(ref)
  const wired =
    ref.parts[0] === 'steps' &&
    ref.parts[2] === 'outputs' &&
    ref.parts.length >= 4
  return { set: true, wired, ...(wired ? {} : { mapped: path }) }
}

type RegistryPort = StepType['inputs'][string]

function inputPort(name: string, port: RegistryPort, given: Loose): CanvasPort {
  const held = holding(given, name)
  const optional = port.optional === true
  return {
    name,
    type: port.type,
    required: port.required,
    ...(port.description ? { description: port.description } : {}),
    label: port.label ?? humanName(name),
    ...(port.help ? { help: port.help } : {}),
    ...(port.example ? { example: port.example } : {}),
    optional,
    ...(port.default ? { default: port.default } : {}),
    ...(port.suggest?.fromOutput ? { suggest: port.suggest.fromOutput } : {}),
    ...held,
    shown: held.wired || (port.required && !port.default && !optional),
  }
}

function undeclaredInput(name: string, given: Loose): CanvasPort {
  return {
    name,
    required: false,
    label: name,
    optional: false,
    ...holding(given, name),
    undeclared: true,
    shown: true,
  }
}

function outputPort(
  name: string,
  port: Partial<RegistryPort>,
  referenced: Set<string>,
): CanvasPort {
  const required = port.required ?? true
  return {
    name,
    type: port.type,
    required,
    ...(port.description ? { description: port.description } : {}),
    label: port.label ?? humanName(name),
    ...(port.help ? { help: port.help } : {}),
    optional: false,
    set: false,
    wired: false,
    shown: required || referenced.has(name),
  }
}

function declaredOutputs(step: Loose, referenced: Set<string>): CanvasPort[] {
  const outputs = isObject(step.outputs) ? step.outputs : {}
  return Object.entries(outputs).map(([name, spec]) => {
    const declared = isObject(spec) ? spec : {}
    return outputPort(
      name,
      {
        type: declared.type as ValueType | undefined,
        ...(typeof declared.description === 'string'
          ? { description: declared.description }
          : {}),
      },
      referenced,
    )
  })
}

const areaPrefixes: Record<string, StepArea> = {
  fetch: 'fetch',
  query: 'query',
  geo: 'geo',
  catalog: 'catalog',
  write: 'catalog',
}

const categoryAreas: Record<string, StepArea> = {
  fetch: 'fetch',
  read: 'read',
  query: 'query',
  layers: 'geo',
  write: 'catalog',
  script: 'script',
}

// What a step does, from the category of its type (else the family of its name): it picks the
// icon of the node.
export function areaOf(
  kind: CanvasNode['kind'],
  uses: string,
  category?: string,
): StepArea {
  if (kind === 'script') {
    return 'script'
  }
  const byCategory = category ? categoryAreas[category] : undefined
  if (byCategory) {
    return byCategory
  }
  const area = areaPrefixes[uses.split('.')[0]!]
  if (area) {
    return area
  }
  return kind === 'go' ? 'go' : 'builtin'
}

const labelKey = (name: string) =>
  `backoffice.pipelines.canvas.node.${name}` as MessageKey

// What a screen reader says of a card: the step, then what is notable about it.
export function nodeLabel(t: Translate, node: CanvasNode): string {
  const parts = [t(labelKey('label'), { heading: node.heading, id: node.id })]
  if (node.problems > 0) {
    parts.push(
      node.problems === 1
        ? t(labelKey('problemsOne'))
        : t(labelKey('problems'), { count: node.problems }),
    )
  }
  if (node.run) {
    parts.push(
      t(labelKey('status'), {
        status: t(`backoffice.pipelines.status.step.${node.run.status}`),
      }),
    )
  }
  if (node.finally) {
    parts.push(t(labelKey('finally')))
  }
  if (node.forEach) {
    parts.push(
      t(labelKey('forEach'), {
        as: node.forEach.as,
        items: node.forEach.items,
        parallel: node.forEach.maxParallel,
      }),
    )
  }
  if (node.when.length > 0) {
    parts.push(
      node.when.length === 1
        ? t(labelKey('whenOne'))
        : t(labelKey('when'), { count: node.when.length }),
    )
  }
  if (node.stopIf.length > 0) {
    parts.push(t(labelKey('stopIf')))
  }
  return parts.join(', ')
}

export function triggerLabel(t: Translate, trigger: CanvasTrigger): string {
  return t('backoffice.pipelines.canvas.trigger.label', {
    summary: trigger.empty
      ? t('backoffice.pipelines.canvas.trigger.nothing').toLocaleLowerCase()
      : trigger.lines.join('; '),
  })
}

function forEachOf(step: Loose): CanvasForEach | undefined {
  if (!isObject(step.forEach)) {
    return undefined
  }
  const { items, as, maxParallel, maxItems } = step.forEach
  return {
    items: text(items),
    as: text(as),
    maxParallel:
      typeof maxParallel === 'number' ? maxParallel : DEFAULT_FOREACH_PARALLEL,
    maxItems: typeof maxItems === 'number' ? maxItems : DEFAULT_FOREACH_ITEMS,
  }
}

// Whether the card prints a second line under the label of the input: where it is wired from, or its value.
export function hasSubline(port: CanvasPort): boolean {
  if (port.wired) {
    return false
  }
  if (port.set) {
    return Boolean(port.mapped || port.value)
  }
  return Boolean(port.default)
}

export function subline(t: Translate, port: CanvasPort): string {
  if (port.wired) {
    return ''
  }
  if (port.set) {
    return port.mapped
      ? sourceWords(t, `\${${port.mapped}}`)
      : (port.value ?? '')
  }
  return port.default ? sourceWords(t, port.default) : ''
}

// Inputs and outputs side by side, the sockets the card shows first.
function cardRows(
  inputs: CanvasPort[],
  outputs: CanvasPort[],
  expanded: boolean,
): CanvasRow[] {
  const take = (ports: CanvasPort[]) =>
    expanded
      ? [...ports.filter((p) => p.shown), ...ports.filter((p) => !p.shown)]
      : ports.filter((port) => port.shown)
  const left = take(inputs)
  const right = take(outputs)
  const rows: CanvasRow[] = []
  for (let at = 0; at < Math.max(left.length, right.length); at++) {
    const input = left[at]
    const tall = input !== undefined && hasSubline(input)
    rows.push({
      ...(input ? { input } : {}),
      ...(right[at] ? { output: right[at] } : {}),
      height: tall ? ROW_TALL_HEIGHT : ROW_HEIGHT,
    })
  }
  return rows
}

export function nodeHeight(rows: CanvasRow[], hidden: number): number {
  const body = rows.reduce((sum, row) => sum + row.height, 0)
  return HEAD_HEIGHT + body + (hidden > 0 ? MORE_HEIGHT : 0) + NODE_PADDING
}

function buildNode(
  id: string,
  step: Loose,
  stepTypes: StepType[],
  statuses: Map<string, StepRunSummary>,
  referenced: string[],
  problems: number,
  expanded: boolean,
): CanvasNode {
  const kind = (text(step.kind) || 'builtin') as CanvasNode['kind']
  const uses = text(step.uses)
  const type =
    kind === 'script'
      ? undefined
      : stepTypes.find((candidate) => candidate.uses === uses)
  const given = isObject(step.with) ? step.with : {}
  const inputs = Object.entries(type?.inputs ?? {}).map(([name, port]) =>
    inputPort(name, port, given),
  )
  for (const name of Object.keys(given)) {
    if (!inputs.some((port) => port.name === name)) {
      inputs.push(undeclaredInput(name, given))
    }
  }
  const forEach = forEachOf(step)
  const seen = new Set(referenced)
  const declared =
    kind === 'script'
      ? declaredOutputs(step, seen)
      : Object.entries(type?.outputs ?? {}).map(([name, port]) =>
          outputPort(name, port, seen),
        )
  const outputs = forEach
    ? declared.map((port) => ({ ...port, type: 'list' as const }))
    : declared
  for (const name of referenced) {
    if (!outputs.some((port) => port.name === name)) {
      outputs.push({
        name,
        required: false,
        label: humanName(name),
        optional: false,
        set: false,
        wired: false,
        undeclared: true,
        shown: true,
      })
    }
  }
  const hidden =
    inputs.filter((port) => !port.shown).length +
    outputs.filter((port) => !port.shown).length
  const rows = cardRows(inputs, outputs, expanded && hidden > 0)
  const summary = statuses.get(id)
  const category = type?.category ?? (kind === 'script' ? 'script' : '')
  const named = text(step.name)
  const typeTitle = type?.title || (kind === 'script' ? scriptName(uses) : uses)
  const partial = {
    id,
    title: named || id,
    heading: named || typeTitle,
    typeTitle,
    summary: type?.summary ?? '',
    category,
    kind,
    area: areaOf(kind, uses, category),
    uses,
    known: kind === 'script' || type !== undefined,
    inputs,
    outputs,
    rows,
    hidden,
    expanded: expanded && hidden > 0,
    when: conditions(step, 'when'),
    stopIf: conditions(step, 'stopIf'),
    finally: step.finally === true,
    problems,
    ...(forEach ? { forEach } : {}),
    ...(summary
      ? {
          run: {
            status: summary.status,
            attempts: summary.attempts,
            ...(summary.items !== undefined ? { items: summary.items } : {}),
          },
        }
      : {}),
  }
  const size = { width: NODE_WIDTH, height: nodeHeight(rows, hidden) }
  return { ...partial, ...size }
}

const reasonKinds: Record<string, EdgeReason['kind']> = {
  after: 'after',
  with: 'with',
  items: 'items',
  when: 'when',
  stopIf: 'stopIf',
}

// The input holds nothing but one output of the source: the canvas draws a wire for it.
function isWire(
  source: FlowDoc['graph']['sources'][number],
  raw: Map<string, Loose>,
): boolean {
  if (source.kind !== 'with' || !source.top || source.via === '') {
    return false
  }
  const given = raw.get(source.to)?.with
  const value = isObject(given) ? given[source.input] : undefined
  const ref = typeof value === 'string' ? exactRef(value) : null
  return (
    ref !== null &&
    ref.parts[0] === 'steps' &&
    ref.parts[1] === source.from &&
    ref.parts[2] === 'outputs' &&
    ref.parts[3] === source.via
  )
}

function dependencyEdges(
  flow: FlowDoc,
  nodes: Map<string, CanvasNode>,
  raw: Map<string, Loose>,
): CanvasEdge[] {
  const edges = new Map<string, CanvasEdge>()
  for (const source of flow.graph.sources) {
    const from = nodes.get(source.from)
    const to = nodes.get(source.to)
    if (!from || !to || from.id === to.id) {
      continue
    }
    const id = `dep:${source.from}>${source.to}`
    const reason: EdgeReason = {
      kind: reasonKinds[source.kind]!,
      input: source.kind === 'with' ? source.input : '',
      via: source.via,
      path: source.path,
      wire: isWire(source, raw),
    }
    const known = edges.get(id)
    if (known) {
      known.reasons.push(reason)
      continue
    }
    const skipped =
      from.run?.status === 'skipped' || to.run?.status === 'skipped'
    edges.set(id, {
      id,
      from: source.from,
      to: source.to,
      relation: 'dependency',
      sourceHandle: OUT_HANDLE,
      targetHandle: IN_HANDLE,
      dashed: skipped,
      skipped,
      reasons: [reason],
      waits: false,
    })
  }
  for (const edge of edges.values()) {
    edge.waits = edge.reasons.some((reason) => reason.kind === 'after')
    if (
      edge.reasons.every(
        (reason) => reason.kind === 'when' || reason.kind === 'stopIf',
      )
    ) {
      edge.relation = 'condition'
      edge.dashed = true
    }
  }
  return [...edges.values()]
}

function buildTrigger(summary: TriggerSummary): CanvasModel['trigger'] {
  return {
    ...summary,
    id: TRIGGER_ID,
    width: TRIGGER_WIDTH,
    height: TRIGGER_HEIGHT,
  }
}

// The trigger starts every step that waits for nothing.
function triggerEdges(nodes: CanvasNode[], edges: CanvasEdge[]): CanvasEdge[] {
  const waiting = new Set(edges.map((edge) => edge.to))
  return nodes
    .filter((node) => !waiting.has(node.id))
    .map((node) => ({
      id: `trigger:${TRIGGER_ID}>${node.id}`,
      from: TRIGGER_ID,
      to: node.id,
      relation: 'trigger' as const,
      sourceHandle: OUT_HANDLE,
      targetHandle: IN_HANDLE,
      dashed: false,
      skipped: false,
      reasons: [],
      waits: false,
    }))
}

export interface CanvasExtras {
  // Validation problems per step id.
  problems?: Record<string, number>
  trigger?: TriggerSummary
  // Steps whose card shows every socket.
  expanded?: ReadonlySet<string>
}

export const WIRE_SEPARATOR = '#'

export function wireId(edge: string, input: string): string {
  return `${edge}${WIRE_SEPARATOR}${input}`
}

function wiresOf(edges: CanvasEdge[], nodes: Map<string, CanvasNode>) {
  const wires: CanvasWire[] = []
  for (const edge of edges) {
    for (const reason of edge.reasons) {
      if (!reason.wire) {
        continue
      }
      const output = nodes
        .get(edge.from)
        ?.outputs.find((port) => port.name === reason.via)
      wires.push({
        id: wireId(edge.id, reason.input),
        edge: edge.id,
        from: edge.from,
        to: edge.to,
        output: reason.via,
        input: reason.input,
        ...(output?.type ? { type: output.type } : {}),
      })
    }
  }
  return wires
}

// Everything the canvas draws, derived from the document and the registry; never stored.
export function buildCanvasModel(
  flow: FlowDoc,
  stepTypes: StepType[],
  statuses: StepRunSummary[] = [],
  extras: CanvasExtras = {},
): CanvasModel {
  const summaries = new Map(statuses.map((item) => [item.stepId, item]))
  const raw = rawSteps(flow)
  const referenced = new Map<string, string[]>()
  for (const source of flow.graph.sources) {
    if (
      source.via !== '' &&
      !referenced.get(source.from)?.includes(source.via)
    ) {
      referenced.set(source.from, [
        ...(referenced.get(source.from) ?? []),
        source.via,
      ])
    }
  }
  const nodes = new Map<string, CanvasNode>()
  for (const id of flow.graph.steps) {
    const step = raw.get(id)
    if (step) {
      nodes.set(
        id,
        buildNode(
          id,
          step,
          stepTypes,
          summaries,
          referenced.get(id) ?? [],
          extras.problems?.[id] ?? 0,
          extras.expanded?.has(id) ?? false,
        ),
      )
    }
  }
  const list = [...nodes.values()]
  const edges = dependencyEdges(flow, nodes, raw)
  const wires = wiresOf(edges, nodes)
  if (!extras.trigger) {
    return { nodes: list, edges, wires }
  }
  return {
    nodes: list,
    edges: [...triggerEdges(list, edges), ...edges],
    wires,
    trigger: buildTrigger(extras.trigger),
  }
}

// The engine's rule: same type, or an integer into a number; an unknown type fits anything.
export function typesFit(
  have: ValueType | undefined,
  want: ValueType | undefined,
) {
  if (have === undefined || want === undefined || have === want) {
    return true
  }
  return have === 'integer' && want === 'number'
}

export class ConnectionRefused extends Error {
  readonly say: EditMessage | undefined

  constructor(message: string, say?: EditMessage) {
    super(message)
    this.say = say
  }
}

function isFinallyNode(model: CanvasModel, id: string): boolean {
  return model.nodes.find((candidate) => candidate.id === id)?.finally ?? false
}

// Refuses the pairs no flow can express; cycles are left to the document, which names them.
export function checkConnection(
  model: CanvasModel,
  from: string,
  to: string,
): void {
  if (from === to) {
    throw new ConnectionRefused(`Step "${from}" cannot depend on itself.`, {
      key: 'backoffice.pipelines.canvas.refused.self',
      params: { step: from },
    })
  }
  if (isFinallyNode(model, from) && !isFinallyNode(model, to)) {
    throw new ConnectionRefused(
      `Step "${from}" is a finally step and runs after every other step, so step "${to}" cannot wait for it. Mark "${to}" as a finally step too.`,
      {
        key: 'backoffice.pipelines.canvas.refused.finally',
        params: { from, to },
      },
    )
  }
}
