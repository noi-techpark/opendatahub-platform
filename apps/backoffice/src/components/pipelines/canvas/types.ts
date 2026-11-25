import type { components } from '../../../api/orchestrator.ts'
import type { Condition, StepKind, ValueType } from '../../../flowdoc/index.ts'
import type { StepStatus } from '../../../composables/engine-types.ts'

export type StepType = components['schemas']['StepType']
export type ScriptSummary = Pick<
  components['schemas']['Script'],
  'name' | 'language' | 'description'
>

export interface CanvasPort {
  name: string
  type?: ValueType
  required: boolean
  description?: string
  // What people call it; the name when the step type has no label.
  label: string
  help?: string
  example?: string
  // True when the input is rarely needed, so editors fold it.
  optional: boolean
  // The reference the engine fills in when the flow gives nothing.
  default?: string
  // The output name editors map this input from.
  suggest?: string
  // An input only: the step gives it a value (a literal or a reference).
  set: boolean
  // An input that holds exactly the output of another step: the canvas draws it as a wire.
  wired: boolean
  // An input that holds exactly a reference to something else, as the reference path.
  mapped?: string
  // An input that holds a typed value, as text.
  value?: string
  // An output the flow refers to although the step type or script does not declare it.
  undeclared?: boolean
  // On the card without expanding it: connected, or required without a default.
  shown: boolean
}

// One line of a node card: an input socket on the left, an output socket on the right.
export interface CanvasRow {
  input?: CanvasPort
  output?: CanvasPort
  height: number
}

export interface CanvasRun {
  status: StepStatus
  attempts: number
  // How many entries a forEach step expanded to.
  items?: number
}

// What a forEach step fans out over, as written in the flow.
export interface CanvasForEach {
  items: string
  as: string
  maxParallel: number
  maxItems: number
}

// The family of a step type, which picks the icon and the group in the nodes panel.
export type StepArea =
  'fetch' | 'read' | 'query' | 'geo' | 'catalog' | 'script' | 'go' | 'builtin'

export interface CanvasNode {
  id: string
  // The name the author gave the step, or its id.
  title: string
  // What the card shows large: the author's name, else the step type's title, else the script's name.
  heading: string
  // What the step is without a name of its own: the type's title, or the script's name.
  typeTitle: string
  // One line, in plain words, saying what the step does; empty for a script.
  summary: string
  category: string
  kind: StepKind
  area: StepArea
  uses: string
  known: boolean
  inputs: CanvasPort[]
  outputs: CanvasPort[]
  rows: CanvasRow[]
  // Sockets the card folds into "+N more"; with `expanded` they are all on the card.
  hidden: number
  expanded: boolean
  when: Condition[]
  stopIf: Condition[]
  // Runs after every other step has ended, whatever the outcome.
  finally: boolean
  forEach?: CanvasForEach
  run?: CanvasRun
  // Validation problems the editor shows on the node.
  problems: number
  width: number
  height: number
}

// What starts the flow, written for the trigger node.
export interface TriggerSummary {
  lines: string[]
  // Nothing starts the flow yet.
  empty: boolean
}

export interface CanvasTrigger extends TriggerSummary {
  id: string
  width: number
  height: number
}

export type EdgeRelation = 'dependency' | 'condition' | 'trigger'

// One place in the target step that makes it depend on the source step.
export interface EdgeReason {
  kind: 'after' | 'with' | 'items' | 'when' | 'stopIf'
  // The input of the target that holds the reference; empty for the other kinds.
  input: string
  // The output of the source the reference names; empty for `after` and conditions.
  via: string
  path: string
  // The input holds exactly this output: a wire between two sockets.
  wire: boolean
}

// Every dependency of one step on another is one edge, however many places state it.
export interface CanvasEdge {
  id: string
  from: string
  to: string
  relation: EdgeRelation
  sourceHandle: string
  targetHandle: string
  dashed: boolean
  skipped: boolean
  reasons: EdgeReason[]
  // The target lists the source in its `after`.
  waits: boolean
}

// A connection between one output and one input: the canvas draws it as a typed wire.
export interface CanvasWire {
  id: string
  edge: string
  from: string
  to: string
  output: string
  input: string
  type?: ValueType
}

export interface CanvasModel {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  wires: CanvasWire[]
  trigger?: CanvasTrigger
}
