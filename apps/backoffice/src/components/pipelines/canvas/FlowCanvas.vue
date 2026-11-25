<script setup lang="ts">
import '@xyflow/vue/dist/style.css'
import { useMessages } from '@opendatahub/i18n/vue'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch,
} from 'vue'
import {
  MarkerType,
  VueFlow,
  type Connection,
  type Edge,
  type Node,
  type VueFlowInstance,
} from '@xyflow/vue'
import {
  FlowEditError,
  addStep,
  disconnect,
  layoutOf,
  removeAfter,
  removeStep,
  replaceLayout,
  sayError,
  setLayout,
  type FlowDoc,
  type NewStep,
  type Point,
} from '../../../flowdoc/index.ts'
import type { StepRunSummary } from '../../../composables/engine-types.ts'
import ConnectDialog from './ConnectDialog.vue'
import DeleteStepDialog from './DeleteStepDialog.vue'
import EdgeDialog from './EdgeDialog.vue'
import FlowEdge from './FlowEdge.vue'
import FlowNode from './FlowNode.vue'
import NodeMenu from './NodeMenu.vue'
import NewScriptDialog from './NewScriptDialog.vue'
import NodesPanel from './NodesPanel.vue'
import TriggerNode from './TriggerNode.vue'
import { connectSockets, connectSteps, referencesOf } from './connect.ts'
import { STARTER_OUTPUTS } from '../script/starter.ts'
import { canvasKey } from './context.ts'
import { deletionWarning } from './deletion.ts'
import {
  columnLayout,
  elkLayout,
  layoutKey,
  spotAfter,
  type Positions,
  type Rect,
} from './layout.ts'
import {
  ConnectionRefused,
  TRIGGER_ID,
  buildCanvasModel,
  inHandle,
  nodeLabel,
  triggerLabel,
  outHandle,
  portOfHandle,
  typesFit,
} from './model.ts'
import { applySuggestions } from './suggest.ts'
import { typeColor } from './type-style.ts'
import { directionOf, neighbour, type Box } from './navigation.ts'
import {
  PICKER_DRAG_TYPE,
  SCRIPTS_CATEGORY,
  newStepId,
  paletteEntries,
  type PaletteEntry,
} from './palette.ts'
import type {
  CanvasEdge,
  CanvasWire,
  ScriptSummary,
  StepType,
  TriggerSummary,
} from './types.ts'

const props = withDefaults(
  defineProps<{
    flow: FlowDoc
    stepTypes?: StepType[]
    scripts?: ScriptSummary[]
    readonly?: boolean
    statuses?: StepRunSummary[]
    // A step id, or the trigger's.
    selected?: string
    label?: string
    // What starts the flow; the canvas draws the trigger node only when it is given.
    trigger?: TriggerSummary
    // Validation problems per step id.
    problems?: Record<string, number>
    // Fill the height of the parent instead of a fixed height.
    fill?: boolean
  }>(),
  {
    stepTypes: () => [],
    scripts: () => [],
    readonly: false,
    statuses: () => [],
    selected: '',
    label: undefined,
    trigger: undefined,
    problems: () => ({}),
    fill: false,
  },
)
const emit = defineEmits<{
  'update:flow': [flow: FlowDoc]
  select: [stepId: string]
  // A double click, or Enter, on a step or on the trigger.
  open: [stepId: string]
}>()

const { t } = useMessages()
const GRID = 20
// Below this zoom the text of a node stops being readable; a bigger flow is panned, not shrunk.
const READABLE_ZOOM = 0.8

const root = ref<HTMLElement>()
const surface = ref<HTMLElement>()
const instance = shallowRef<VueFlowInstance>()
const nodes = ref<Node[]>([])
const edges = ref<Edge[]>([])
const selectedId = ref(props.selected)
const selectedEdge = ref('')
const hoveredEdge = ref('')
const message = ref<{ text: string; error: boolean }>()
const deleting = ref('')
const deleteDialog = ref<InstanceType<typeof DeleteStepDialog>>()
const picker = ref<{ after: string } | null>(null)
const menu = ref<{ id: string; x: number; y: number } | null>(null)
const connecting = ref('')
const connectError = ref('')
const connectDialog = ref<InstanceType<typeof ConnectDialog>>()
const creatingScript = ref<{ after: string; finallyStep: boolean } | null>(null)
const newScriptDialog = ref<InstanceType<typeof NewScriptDialog>>()
const removing = ref<CanvasEdge | null>(null)
const expanded = ref<ReadonlySet<string>>(new Set())
const removeError = ref('')
const edgeDialog = ref<InstanceType<typeof EdgeDialog>>()

const editable = computed(() => !props.readonly)
const extras = computed(() => ({
  problems: props.problems,
  expanded: expanded.value,
  ...(props.trigger ? { trigger: props.trigger } : {}),
}))
const model = computed(() =>
  buildCanvasModel(props.flow, props.stepTypes, props.statuses, extras.value),
)
const stored = computed(() => layoutOf(props.flow))
const auto = shallowRef<Positions>(columnLayout(model.value))
const entries = computed(() => paletteEntries(props.stepTypes, props.scripts))
const warning = computed(() =>
  deleting.value
    ? deletionWarning(props.flow, deleting.value)
    : { references: [], afters: [] },
)
const blocked = computed(() => {
  const first = props.flow.syntaxProblems[0]
  if (!first) {
    return ''
  }
  return t('backoffice.pipelines.canvas.yamlBlocked', {
    detail: first.say ? t(first.say.key, first.say.params) : first.message,
  })
})

// What the document holds wins; a node it has no position for takes the automatic one.
const positions = computed<Positions>(() => {
  const found: Positions = new Map()
  for (const node of model.value.nodes) {
    found.set(
      node.id,
      stored.value.nodes[node.id] ?? auto.value.get(node.id) ?? { x: 0, y: 0 },
    )
  }
  if (model.value.trigger) {
    found.set(
      TRIGGER_ID,
      stored.value.trigger ?? auto.value.get(TRIGGER_ID) ?? { x: 0, y: 0 },
    )
  }
  return found
})

const needsAutoLayout = computed(
  () =>
    model.value.nodes.some((node) => !(node.id in stored.value.nodes)) ||
    (model.value.trigger !== undefined && stored.value.trigger === undefined),
)

function report(text: string, error = false) {
  message.value = { text, error }
}

function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function rebuild() {
  const previous = new Map(nodes.value.map((node) => [node.id, node]))
  const list: Node[] = model.value.nodes.map((node) => ({
    id: node.id,
    type: 'step',
    position: positions.value.get(node.id) ?? { x: 0, y: 0 },
    data: node as unknown as Record<string, unknown>,
    width: node.width,
    height: node.height,
    selected: node.id === selectedId.value,
    draggable: editable.value,
    connectable: editable.value,
    focusable: true,
    ariaLabel: nodeLabel(t, node),
  }))
  const trigger = model.value.trigger
  if (trigger) {
    list.unshift({
      id: trigger.id,
      type: 'trigger',
      position: positions.value.get(trigger.id) ?? { x: 0, y: 0 },
      data: trigger as unknown as Record<string, unknown>,
      width: trigger.width,
      height: trigger.height,
      selected: trigger.id === selectedId.value,
      draggable: editable.value,
      connectable: false,
      focusable: true,
      ariaLabel: triggerLabel(t, trigger),
    })
  }
  nodes.value = list.map((node) => {
    const before = previous.get(node.id)
    return {
      ...node,
      ...(before?.dragging ? { position: before.position } : {}),
      ...(before?.measured ? { measured: before.measured } : {}),
    }
  })
  edges.value = buildEdges()
}

const ORDER_ARROW = { type: MarkerType.ArrowClosed, color: '#707c7e' }

function orderEdge(edge: CanvasEdge): Edge {
  const fixed = edge.relation === 'trigger'
  return {
    id: edge.id,
    type: 'flow',
    source: edge.from,
    target: edge.to,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    class: [
      'flow-edge',
      `flow-edge-${edge.relation}`,
      edge.dashed ? 'is-dashed' : '',
    ]
      .filter(Boolean)
      .join(' '),
    data: { from: edge.from, to: edge.to },
    markerEnd: ORDER_ARROW,
    selected: edge.id === selectedEdge.value,
    selectable: editable.value && !fixed,
    focusable: editable.value && !fixed,
    interactionWidth: 20,
    ariaLabel: t(
      fixed
        ? 'backoffice.pipelines.canvas.edge.trigger'
        : 'backoffice.pipelines.canvas.edge.order',
      { from: edge.from, to: edge.to },
    ),
  }
}

function wireEdge(wire: CanvasWire, skipped: boolean): Edge {
  const output = model.value.nodes
    .find((node) => node.id === wire.from)
    ?.outputs.find((port) => port.name === wire.output)
  const input = model.value.nodes
    .find((node) => node.id === wire.to)
    ?.inputs.find((port) => port.name === wire.input)
  return {
    id: wire.id,
    type: 'flow',
    source: wire.from,
    target: wire.to,
    sourceHandle: outHandle(wire.output),
    targetHandle: inHandle(wire.input),
    class: ['flow-edge', 'flow-edge-wire', skipped ? 'is-dashed' : '']
      .filter(Boolean)
      .join(' '),
    style: { '--wire': typeColor(wire.type) },
    data: {
      from: wire.from,
      to: wire.to,
      output: output?.label ?? wire.output,
      input: input?.label ?? wire.input,
    },
    selected: wire.id === selectedEdge.value,
    selectable: editable.value,
    focusable: editable.value,
    interactionWidth: 20,
    ariaLabel: t('backoffice.pipelines.canvas.edge.wire', {
      from: wire.from,
      output: output?.label ?? wire.output,
      to: wire.to,
      input: input?.label ?? wire.input,
    }),
  }
}

// A dependency the typed sockets say nothing about keeps its run-order line.
function buildEdges(): Edge[] {
  const found: Edge[] = []
  const wires = model.value.wires
  for (const edge of model.value.edges) {
    const wired = wires.filter((wire) => wire.edge === edge.id)
    if (edge.relation === 'trigger' || wired.length === 0) {
      found.push(orderEdge(edge))
    } else if (edge.reasons.some((reason) => !reason.wire)) {
      found.push(orderEdge(edge))
    }
    for (const wire of wired) {
      found.push(wireEdge(wire, edge.skipped))
    }
  }
  return found
}

let layoutRun = 0
let fitNext = true
async function layout() {
  const run = ++layoutRun
  const current = model.value
  auto.value = columnLayout(current)
  if (needsAutoLayout.value) {
    try {
      const computed = await elkLayout(current)
      if (run !== layoutRun) {
        return
      }
      auto.value = computed
    } catch {
      auto.value = columnLayout(current)
    }
  }
  rebuild()
  if (!fitNext) {
    return
  }
  fitNext = false
  await nextTick()
  await new Promise((resolve) => requestAnimationFrame(resolve))
  if (run === layoutRun) {
    fitReadable()
  }
}

// Fits the flow in the view, but never below the zoom where node text is readable: a flow that
// does not fit starts at its first step and is panned.
function fitReadable() {
  const view = surface.value?.getBoundingClientRect()
  const boxes = allBoxes()
  if (!instance.value || !view || view.width === 0 || boxes.length === 0) {
    return
  }
  const pad = 32
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const width = Math.max(...boxes.map((box) => box.x + box.width)) - left
  const height = Math.max(...boxes.map((box) => box.y + box.height)) - top
  const fits = Math.min(
    (view.width - 2 * pad) / width,
    (view.height - 2 * pad) / height,
  )
  const zoom = Math.min(1, Math.max(READABLE_ZOOM, fits))
  const x =
    width * zoom + 2 * pad <= view.width ? (view.width - width * zoom) / 2 : pad
  const y =
    height * zoom + 2 * pad <= view.height
      ? (view.height - height * zoom) / 2
      : pad
  void instance.value.setViewport(
    { x: x - left * zoom, y: y - top * zoom, zoom },
    { duration: reducedMotion() ? 0 : 200 },
  )
}

function fitAll() {
  void instance.value?.fitView({
    duration: reducedMotion() ? 0 : 200,
    padding: 0.12,
  })
}

function zoomBy(direction: 1 | -1) {
  const options = { duration: reducedMotion() ? 0 : 150 }
  void (direction === 1
    ? instance.value?.zoomIn(options)
    : instance.value?.zoomOut(options))
}

watch(() => layoutKey(model.value), layout, { immediate: true })

// The sockets of a card move when its rows change; the canvas has to measure them again.
const socketKey = computed(() =>
  model.value.nodes
    .map((node) => {
      const sockets = node.rows
        .map((row) => `${row.input?.name ?? ''}/${row.output?.name ?? ''}`)
        .join(',')
      return `${node.id}:${sockets}`
    })
    .join('|'),
)
watch(socketKey, async () => {
  await nextTick()
  instance.value?.updateNodeInternals(model.value.nodes.map((node) => node.id))
})
watch([model, positions, selectedId, selectedEdge, editable], () => rebuild(), {
  immediate: true,
})
// The selected step stays in sight when the panel beside the canvas narrows it.
function ensureVisible(id: string) {
  const box = boxOf(id)
  const view = surface.value?.getBoundingClientRect()
  const node = root.value?.querySelector<HTMLElement>(
    `.vue-flow__node[data-id="${CSS.escape(id)}"]`,
  )
  if (!box || !view || !node || !instance.value) {
    return
  }
  const at = node.getBoundingClientRect()
  const inside =
    at.left >= view.left &&
    at.right <= view.right &&
    at.top >= view.top &&
    at.bottom <= view.bottom
  if (!inside) {
    void instance.value.setCenter(
      box.x + box.width / 2,
      box.y + box.height / 2,
      {
        zoom: instance.value.getViewport().zoom,
        duration: reducedMotion() ? 0 : 200,
      },
    )
  }
}

watch(
  () => props.selected,
  (id) => {
    selectedId.value = id
    if (id) {
      void nextTick(() => ensureVisible(id))
    }
  },
)

let resizer: ResizeObserver | undefined
let resizeFrame = 0
onMounted(() => {
  if (!surface.value || typeof ResizeObserver === 'undefined') {
    return
  }
  resizer = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => {
      if (selectedId.value) {
        ensureVisible(selectedId.value)
      }
    })
  })
  resizer.observe(surface.value)
})
watch(
  () => props.flow,
  () => {
    if (
      selectedId.value &&
      selectedId.value !== TRIGGER_ID &&
      !props.flow.graph.has(selectedId.value)
    ) {
      selectedId.value = ''
    }
    const drawn =
      model.value.edges.some((edge) => edge.id === selectedEdge.value) ||
      model.value.wires.some((item) => item.id === selectedEdge.value)
    if (!drawn) {
      selectedEdge.value = ''
    }
  },
)

function change(next: FlowDoc, text: string) {
  report(text)
  emit('update:flow', next)
}

function fail(error: unknown) {
  if (error instanceof FlowEditError || error instanceof ConnectionRefused) {
    const text = sayError(error, t)
    report(text, true)
    connectError.value = connecting.value ? text : ''
    return false
  }
  throw error
}

function boxOf(id: string): Rect | undefined {
  const at = positions.value.get(id)
  if (!at) {
    return undefined
  }
  const node =
    id === TRIGGER_ID
      ? model.value.trigger
      : model.value.nodes.find((candidate) => candidate.id === id)
  return node ? { ...at, width: node.width, height: node.height } : undefined
}

function allBoxes(): Rect[] {
  const found: Rect[] = []
  for (const id of positions.value.keys()) {
    const box = boxOf(id)
    if (box) {
      found.push(box)
    }
  }
  return found
}

function snap(point: Point): Point {
  return {
    x: Math.round(point.x / GRID) * GRID,
    y: Math.round(point.y / GRID) * GRID,
  }
}

function toChange(moved: Map<string, Point>) {
  const nodesChange: Record<string, Point> = {}
  let trigger: Point | undefined
  for (const [id, point] of moved) {
    if (id === TRIGGER_ID) {
      trigger = point
    } else {
      nodesChange[id] = point
    }
  }
  return { nodes: nodesChange, ...(trigger ? { trigger } : {}) }
}

// A document without a layout shows the automatic one; the first position written pins every
// node where it is on screen, so nothing else jumps.
function pinned(flow: FlowDoc): FlowDoc {
  const have = layoutOf(flow)
  if (Object.keys(have.nodes).length > 0 || have.trigger) {
    return flow
  }
  const snapped = new Map<string, Point>()
  for (const [id, point] of positions.value) {
    snapped.set(id, snap(point))
  }
  return setLayout(flow, toChange(snapped))
}

function writePositions(moved: Map<string, Point>) {
  try {
    const next = setLayout(pinned(props.flow), toChange(moved))
    if (next !== props.flow) {
      emit('update:flow', next)
    }
  } catch (error) {
    fail(error)
  }
}

function onDragStop(event: { nodes: Node[] }) {
  if (!editable.value) {
    return
  }
  const moved = new Map<string, Point>()
  for (const node of event.nodes) {
    moved.set(node.id, snap(node.position))
  }
  writePositions(moved)
}

async function arrange() {
  try {
    const computed = await elkLayout(model.value)
    const nodesChange: Record<string, Point> = {}
    let trigger: Point | undefined
    for (const [id, point] of computed) {
      if (id === TRIGGER_ID) {
        trigger = point
      } else {
        nodesChange[id] = point
      }
    }
    const next = replaceLayout(props.flow, {
      nodes: nodesChange,
      ...(trigger ? { trigger } : {}),
    })
    fitNext = true
    if (next === props.flow) {
      report(t('backoffice.pipelines.canvas.msg.alreadyArranged'))
      return
    }
    change(next, t('backoffice.pipelines.canvas.msg.arranged'))
  } catch (error) {
    fail(error)
  }
}

function join(from: string, to: string) {
  connectError.value = ''
  try {
    const { flow, mapped } = connectSteps(
      props.flow,
      model.value,
      props.stepTypes,
      from,
      to,
    )
    if (flow === props.flow) {
      report(t('backoffice.pipelines.canvas.msg.alreadyWaits', { to, from }))
      return true
    }
    change(
      flow,
      mapped.length
        ? t('backoffice.pipelines.canvas.msg.waitsFilled', {
            to,
            from,
            inputs: mapped.map(inputLabel(to)).join(', '),
          })
        : t('backoffice.pipelines.canvas.msg.waits', { to, from }),
    )
    emit('open', to)
    return true
  } catch (error) {
    return fail(error)
  }
}

let dragFrom = ''
let joined = false

function onConnectStart(start: {
  nodeId?: string | null
  handleType?: string | null
}) {
  joined = false
  dragFrom =
    start.nodeId && start.nodeId !== TRIGGER_ID && start.handleType === 'source'
      ? start.nodeId
      : ''
}

function inputLabel(stepId: string) {
  return (name: string) =>
    model.value.nodes
      .find((node) => node.id === stepId)
      ?.inputs.find((port) => port.name === name)?.label ?? name
}

// A connection from one typed socket to another sets that input to the output; one between the
// run-order sockets only makes the step wait.
function wire(connection: Connection) {
  const out = portOfHandle(connection.sourceHandle)
  const into = portOfHandle(connection.targetHandle)
  if (!out || !into) {
    return join(connection.source, connection.target)
  }
  connectError.value = ''
  try {
    const next = connectSockets(
      props.flow,
      model.value,
      connection.source,
      out.name,
      connection.target,
      into.name,
    )
    if (next === props.flow) {
      report(t('backoffice.pipelines.canvas.msg.alreadyConnected'))
      return true
    }
    const label = inputLabel(connection.target)(into.name)
    change(
      next,
      t('backoffice.pipelines.canvas.msg.connected', {
        from: connection.source,
        input: label,
        to: connection.target,
      }),
    )
    return true
  } catch (error) {
    return fail(error)
  }
}

// Only sockets of the same kind connect, and a run-order socket only meets another one.
function validConnection(connection: Connection | Edge): boolean {
  const out = portOfHandle(connection.sourceHandle)
  const into = portOfHandle(connection.targetHandle)
  if (!out || !into) {
    return !out && !into
  }
  const from = model.value.nodes.find((node) => node.id === connection.source)
  const to = model.value.nodes.find((node) => node.id === connection.target)
  const have = from?.outputs.find((port) => port.name === out.name)
  const want = to?.inputs.find((port) => port.name === into.name)
  return typesFit(have?.type, want?.type)
}

function onConnect(connection: Connection) {
  if (!editable.value) {
    return
  }
  joined = true
  if (connection.source === TRIGGER_ID) {
    return
  }
  wire(connection)
}

function pointerOf(event: MouseEvent | TouchEvent) {
  if ('changedTouches' in event) {
    const touch = event.changedTouches[0]
    return touch ? { x: touch.clientX, y: touch.clientY } : undefined
  }
  return { x: event.clientX, y: event.clientY }
}

// Dropping a connection on the body of a step, not on its input handle, makes it wait for the
// step the connection started at.
function onConnectEnd(end: { event: MouseEvent | TouchEvent }) {
  const from = dragFrom
  dragFrom = ''
  if (!from || joined || !editable.value) {
    return
  }
  const at = pointerOf(end.event)
  const hit = at ? document.elementFromPoint(at.x, at.y) : null
  const id = hit?.closest<HTMLElement>('.vue-flow__node')?.dataset.id
  if (id && id !== from && id !== TRIGGER_ID) {
    join(from, id)
  }
}

function onSelection(selection: { nodes: Node[]; edges: Edge[] }) {
  const id = selection.nodes[0]?.id ?? ''
  selectedEdge.value = selection.edges[0]?.id ?? ''
  if (id !== selectedId.value) {
    selectedId.value = id
    emit('select', id)
  }
}

function onNodeClick(event: { node: Node }) {
  closeFloating()
  selectedId.value = event.node.id
  emit('select', event.node.id)
}

function onNodeDoubleClick(event: { node: Node }) {
  closeFloating()
  selectedId.value = event.node.id
  emit('select', event.node.id)
  emit('open', event.node.id)
}

function onPaneClick() {
  closeFloating()
  selectedEdge.value = ''
  if (selectedId.value) {
    selectedId.value = ''
    emit('select', '')
  }
}

function closeFloating() {
  picker.value = null
  menu.value = null
}

// A new step takes what its type suggests from upstream; one that ends up reading the step it
// was added after no longer needs to say it waits for it.
function wireNewStep(flow: FlowDoc, id: string, parent: string | undefined) {
  if (!parent) {
    return { flow, inputs: '' }
  }
  const { flow: filled, mapped } = applySuggestions(flow, props.stepTypes, id)
  if (mapped.length === 0) {
    return { flow, inputs: '' }
  }
  const readsParent = mapped.some((item) => item.step === parent)
  const settled = readsParent ? removeAfter(filled, parent, id) : filled
  const added = buildCanvasModel(settled, props.stepTypes).nodes.find(
    (node) => node.id === id,
  )
  const names = mapped.map(
    (item) =>
      added?.inputs.find((port) => port.name === item.input)?.label ??
      item.input,
  )
  return { flow: settled, inputs: names.join(', ') }
}

function addEntry(
  entry: PaletteEntry,
  finallyStep: boolean,
  options: {
    after?: string
    drop?: Point
    id?: string
    outputs?: NewStep['outputs']
  } = {},
) {
  const after = options.after ?? ''
  const drop = options.drop
  const parent = model.value.nodes.find((node) => node.id === after)
  const id = options.id ?? newStepId(props.flow, entry.uses)
  const asFinally = finallyStep || parent?.finally === true
  const taken = allBoxes()
  const origin = boxOf(after)
  const position = snap(
    drop ??
      (origin
        ? spotAfter(origin, taken)
        : spotAfter(
            { x: -400, y: taken[0]?.y ?? 0, width: 300, height: 0 },
            taken,
          )),
  )
  try {
    const next = addStep(
      pinned(props.flow),
      {
        id,
        kind: entry.kind,
        uses: entry.uses,
        ...(asFinally ? { finally: true } : {}),
        ...(options.outputs ? { outputs: options.outputs } : {}),
        ...(parent ? { after: [parent.id] } : {}),
      },
      { ...(parent ? { after: parent.id } : {}), position },
    )
    const wired = wireNewStep(next, id, parent?.id)
    selectedId.value = id
    picker.value = null
    emit('select', id)
    change(
      wired.flow,
      wired.inputs
        ? t('backoffice.pipelines.canvas.msg.addedFilled', {
            title: entry.title,
            id,
            inputs: wired.inputs,
          })
        : t('backoffice.pipelines.canvas.msg.added', {
            title: entry.title,
            id,
          }),
    )
  } catch (error) {
    fail(error)
  }
}

const flowTitle = computed(() => {
  const named = props.flow.definition?.name
  return typeof named === 'string' && named ? named : 'new-flow'
})
const scriptNames = computed(() => props.scripts.map((script) => script.name))
const newScriptName = computed(
  () => `${flowTitle.value}.${newStepId(props.flow, 'script')}`,
)

function askNewScript(finallyStep: boolean) {
  creatingScript.value = { after: picker.value?.after ?? '', finallyStep }
  void nextTick(() => newScriptDialog.value?.open())
}

// The step is added at once with its script name; the script itself is created from the node
// details, where the starter is edited and saved as revision 1.
function addNewScript(name: string) {
  const request = creatingScript.value
  newScriptDialog.value?.close()
  creatingScript.value = null
  if (!request) return
  const entry: PaletteEntry = {
    key: `script:${name}`,
    kind: 'script',
    uses: name,
    title: name,
    description: '',
    detail: 'script, python',
    suggestsFinally: false,
    category: SCRIPTS_CATEGORY,
    area: 'script',
  }
  addEntry(entry, request.finallyStep, {
    after: request.after,
    id: newStepId(props.flow, name.split('.').pop() ?? 'script'),
    outputs: STARTER_OUTPUTS,
  })
  const id = selectedId.value
  if (id) emit('open', id)
}

function onDragOver(event: DragEvent) {
  if (editable.value && event.dataTransfer?.types.includes(PICKER_DRAG_TYPE)) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
}

function onDrop(event: DragEvent) {
  const raw = event.dataTransfer?.getData(PICKER_DRAG_TYPE)
  if (!raw || !editable.value) {
    return
  }
  event.preventDefault()
  let dropped: { key: string; finallyStep: boolean }
  try {
    dropped = JSON.parse(raw)
  } catch {
    return
  }
  const entry = entries.value.find((candidate) => candidate.key === dropped.key)
  const at = instance.value?.screenToFlowPosition({
    x: event.clientX,
    y: event.clientY,
  })
  if (!entry || !at) {
    return
  }
  addEntry(entry, dropped.finallyStep, {
    drop: { x: at.x - 150, y: at.y - 30 },
  })
}

function askDelete(id: string) {
  closeFloating()
  deleting.value = id
  void nextTick(() => deleteDialog.value?.open())
}

function confirmDelete() {
  const id = deleting.value
  deleteDialog.value?.close()
  deleting.value = ''
  try {
    const next = removeStep(props.flow, id)
    selectedId.value = ''
    emit('select', '')
    change(next, t('backoffice.pipelines.canvas.msg.deleted', { id }))
  } catch (error) {
    fail(error)
  }
}

function finishDisconnect(next: FlowDoc, edge: CanvasEdge) {
  selectedEdge.value = ''
  hoveredEdge.value = ''
  change(
    next,
    t('backoffice.pipelines.canvas.msg.disconnected', {
      from: edge.from,
      to: edge.to,
    }),
  )
}

// A connection that only waits goes at once. One that also carries references asks first, as
// clearing them leaves inputs empty.
function removeConnection(edge: CanvasEdge) {
  if (referencesOf(edge).length > 0) {
    removeError.value = ''
    removing.value = edge
    void nextTick(() => edgeDialog.value?.open())
    return true
  }
  try {
    finishDisconnect(disconnect(props.flow, edge), edge)
    return true
  } catch (error) {
    return fail(error)
  }
}

function confirmClear() {
  const edge = removing.value
  if (!edge) {
    return
  }
  try {
    const next = disconnect(props.flow, edge)
    edgeDialog.value?.close()
    removing.value = null
    finishDisconnect(next, edge)
  } catch (error) {
    if (error instanceof FlowEditError) {
      removeError.value = t('backoffice.pipelines.canvas.msg.removeRefused', {
        detail: sayError(error, t).replace(/\.$/, ''),
        step: edge.to,
      })
      return
    }
    throw error
  }
}

function confirmKeep() {
  const edge = removing.value
  if (!edge) {
    return
  }
  try {
    const next = removeAfter(props.flow, edge.from, edge.to)
    edgeDialog.value?.close()
    removing.value = null
    selectedEdge.value = ''
    change(
      next,
      t('backoffice.pipelines.canvas.msg.keptReferences', {
        to: edge.to,
        from: edge.from,
      }),
    )
  } catch (error) {
    fail(error)
  }
}

// Takes one output out of one input; the step keeps waiting for the other when something else
// still ties them.
function removeWire(wire: CanvasWire) {
  try {
    const next = disconnect(props.flow, {
      from: wire.from,
      to: wire.to,
      input: wire.input,
      via: wire.output,
    })
    selectedEdge.value = ''
    hoveredEdge.value = ''
    change(
      next,
      t('backoffice.pipelines.canvas.msg.disconnected', {
        from: wire.from,
        to: wire.to,
      }),
    )
    return true
  } catch (error) {
    return fail(error)
  }
}

function removeEdgeById(id: string) {
  const wire = model.value.wires.find((candidate) => candidate.id === id)
  if (wire) {
    removeWire(wire)
    return
  }
  const edge = model.value.edges.find((candidate) => candidate.id === id)
  if (edge && edge.relation !== 'trigger') {
    removeConnection(edge)
  }
}

function toggleSockets(id: string) {
  const next = new Set(expanded.value)
  if (!next.delete(id)) {
    next.add(id)
  }
  expanded.value = next
}

let leaveTimer: ReturnType<typeof setTimeout> | undefined
function hoverEdge(id: string) {
  clearTimeout(leaveTimer)
  if (id) {
    hoveredEdge.value = id
    return
  }
  leaveTimer = setTimeout(() => {
    hoveredEdge.value = ''
  }, 250)
}

function openPicker(after: string) {
  menu.value = null
  picker.value = { after }
}

function openMenu(id: string, anchor: HTMLElement) {
  const box = surface.value?.getBoundingClientRect()
  const at = anchor.getBoundingClientRect()
  picker.value = null
  menu.value = {
    id,
    x: at.left - (box?.left ?? 0),
    y: at.bottom - (box?.top ?? 0) + 4,
  }
}

function afterMenu(id: string) {
  void nextTick(() => focusStep(id))
}

function chooseMenu(action: 'edit' | 'add' | 'connect' | 'delete') {
  const id = menu.value?.id ?? ''
  menu.value = null
  if (action === 'edit') {
    selectedId.value = id
    emit('select', id)
    emit('open', id)
  } else if (action === 'add') {
    openPicker(id)
  } else if (action === 'delete') {
    askDelete(id)
  } else {
    connecting.value = id
    connectError.value = ''
    void nextTick(() => connectDialog.value?.open())
  }
}

function closeMenu() {
  const id = menu.value?.id ?? ''
  menu.value = null
  if (id) {
    afterMenu(id)
  }
}

function onConnectForm(from: string, to: string) {
  if (join(from, to)) {
    connectDialog.value?.close()
    connecting.value = ''
  }
}

function onDisconnectForm(edge: CanvasEdge) {
  removeConnection(edge)
}

function onNodeContextMenu(event: {
  event: MouseEvent | TouchEvent
  node: Node
}) {
  if (!editable.value || event.node.id === TRIGGER_ID) {
    return
  }
  event.event.preventDefault()
  const at = pointerOf(event.event)
  const box = surface.value?.getBoundingClientRect()
  if (!at) {
    return
  }
  picker.value = null
  menu.value = {
    id: event.node.id,
    x: at.x - (box?.left ?? 0),
    y: at.y - (box?.top ?? 0),
  }
}

function openDetails(id: string) {
  closeFloating()
  selectedId.value = id
  emit('select', id)
  emit('open', id)
}

provide(canvasKey, {
  editable,
  hoveredEdge,
  selectedEdge,
  askAdd: openPicker,
  openMenu,
  openDetails,
  askDelete,
  removeEdge: removeEdgeById,
  toggleSockets,
  hoverEdge,
})

function nodeElement(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null
  return element?.classList?.contains('vue-flow__node') ? element : null
}

function boxes(): Map<string, Box> {
  const found = new Map<string, Box>()
  for (const id of positions.value.keys()) {
    const box = boxOf(id)
    if (box) {
      found.set(id, box)
    }
  }
  return found
}

function focusStep(id: string) {
  root.value
    ?.querySelector<HTMLElement>(`.vue-flow__node[data-id="${CSS.escape(id)}"]`)
    ?.focus()
}

function typing(target: EventTarget | null) {
  const element = target as HTMLElement | null
  return Boolean(
    element?.closest('input, textarea, select, [contenteditable="true"]'),
  )
}

// A selected connection goes with Delete wherever the focus is on the canvas or on nothing, as a
// click on a line leaves the focus on the page.
function onDocumentKeydown(event: KeyboardEvent) {
  const removing = event.key === 'Delete' || event.key === 'Backspace'
  if (!removing || !editable.value || !selectedEdge.value) {
    return
  }
  const target = event.target as HTMLElement | null
  const onCanvas =
    target === document.body ||
    target?.tagName === 'MAIN' ||
    (root.value?.contains(target) ?? false)
  if (!onCanvas || typing(target) || event.defaultPrevented) {
    return
  }
  const chosen = model.value.edges.find(
    (edge) => edge.id === selectedEdge.value,
  )
  if (chosen && chosen.relation !== 'trigger') {
    event.preventDefault()
    removeConnection(chosen)
    return
  }
  const chosenWire = model.value.wires.find(
    (candidate) => candidate.id === selectedEdge.value,
  )
  if (chosenWire) {
    event.preventDefault()
    removeWire(chosenWire)
  }
}

onMounted(() => document.addEventListener('keydown', onDocumentKeydown))

// Enter opens the details of the step that has the focus, as a double click does.
function onKeydownCapture(event: KeyboardEvent) {
  if (event.key !== 'Enter' || typing(event.target)) {
    return
  }
  const id = nodeElement(event.target)?.dataset.id
  if (id) {
    event.preventDefault()
    event.stopPropagation()
    openDetails(id)
  }
}

function onKeydown(event: KeyboardEvent) {
  if (typing(event.target) || event.defaultPrevented) {
    return
  }
  const removing = event.key === 'Delete' || event.key === 'Backspace'
  const element = nodeElement(event.target)
  const id = element?.dataset.id
  if (!id) {
    return
  }
  const direction = directionOf(event.key)
  if (direction) {
    event.preventDefault()
    const next = neighbour(boxes(), id, direction)
    if (next) {
      focusStep(next)
    }
    return
  }
  if (editable.value && id !== TRIGGER_ID) {
    if (removing) {
      event.preventDefault()
      askDelete(id)
    } else if (
      event.key === 'ContextMenu' ||
      (event.key === 'F10' && event.shiftKey)
    ) {
      event.preventDefault()
      const button = element.querySelector<HTMLElement>('.node-menu-button')
      openMenu(id, button ?? element)
    }
  }
}

defineExpose({ askDelete, fitReadable, fitAll })

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKeydown)
  resizer?.disconnect()
  cancelAnimationFrame(resizeFrame)
  layoutRun++
  clearTimeout(leaveTimer)
})

const a11y = computed(() => ({
  'node.a11yDescription.default': t('backoffice.pipelines.canvas.a11y.node'),
  'node.a11yDescription.keyboardDisabled': t(
    'backoffice.pipelines.canvas.a11y.keyboardOff',
  ),
  'edge.a11yDescription.default': t('backoffice.pipelines.canvas.a11y.edge'),
  'handle.ariaLabel': t('backoffice.pipelines.canvas.a11y.handle'),
}))
</script>

<template>
  <section
    ref="root"
    :aria-label="label ?? t('backoffice.pipelines.canvas.label')"
    class="flex min-h-0 flex-col gap-2"
    :class="fill ? 'h-full' : ''"
    data-testid="flow-canvas"
    @keydown.capture="onKeydownCapture"
    @keydown="onKeydown"
  >
    <p
      v-if="blocked"
      class="bg-warning-soft text-warning rounded-control text-body px-3 py-2 font-bold"
      role="status"
    >
      {{ blocked }}
    </p>
    <div
      ref="surface"
      class="flow-canvas border-line bg-surface-muted relative min-h-80 w-full overflow-hidden rounded border"
      :class="fill ? 'h-full flex-1' : 'h-[32rem]'"
      @dragover="onDragOver"
      @drop="onDrop"
    >
      <VueFlow
        v-model:nodes="nodes"
        v-model:edges="edges"
        :nodes-draggable="editable"
        :nodes-connectable="editable"
        :connect-on-click="false"
        :snap-to-grid="true"
        :snap-grid="[GRID, GRID]"
        :delete-key-code="null"
        :zoom-on-double-click="false"
        :elevate-edges-on-select="false"
        :min-zoom="0.2"
        :max-zoom="1.5"
        :aria-label-config="a11y"
        :is-valid-connection="validConnection"
        @init="instance = $event"
        @connect-start="onConnectStart"
        @connect="onConnect"
        @connect-end="onConnectEnd"
        @selection-change="onSelection"
        @node-click="onNodeClick"
        @node-double-click="onNodeDoubleClick"
        @node-drag-stop="onDragStop"
        @node-context-menu="onNodeContextMenu"
        @pane-click="onPaneClick"
        @edge-mouse-enter="hoverEdge($event.edge.id)"
        @edge-mouse-leave="hoverEdge('')"
      >
        <template #node-step="nodeProps">
          <FlowNode
            :id="nodeProps.id"
            :data="nodeProps.data as never"
            :selected="nodeProps.selected"
          />
        </template>
        <template #node-trigger="nodeProps">
          <TriggerNode
            :id="nodeProps.id"
            :data="nodeProps.data as never"
            :selected="nodeProps.selected"
          />
        </template>
        <template #edge-flow="edgeProps">
          <FlowEdge v-bind="edgeProps" />
        </template>
      </VueFlow>
      <div
        class="canvas-tools border-line bg-surface rounded-control absolute bottom-3 left-3 z-10 flex flex-col overflow-hidden border shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
        role="toolbar"
        :aria-label="t('backoffice.pipelines.canvas.tools.label')"
        aria-orientation="vertical"
        data-testid="canvas-tools"
      >
        <button
          type="button"
          class="canvas-tool"
          data-testid="zoom-in"
          :aria-label="t('backoffice.pipelines.canvas.tools.zoomIn')"
          :title="t('backoffice.pipelines.canvas.tools.zoomIn')"
          @click="zoomBy(1)"
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M8 3v10M3 8h10" />
          </svg>
        </button>
        <button
          type="button"
          class="canvas-tool"
          data-testid="zoom-out"
          :aria-label="t('backoffice.pipelines.canvas.tools.zoomOut')"
          :title="t('backoffice.pipelines.canvas.tools.zoomOut')"
          @click="zoomBy(-1)"
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M3 8h10" />
          </svg>
        </button>
        <button
          type="button"
          class="canvas-tool"
          data-testid="fit-view"
          :aria-label="t('backoffice.pipelines.canvas.tools.fit')"
          :title="t('backoffice.pipelines.canvas.tools.fitTitle')"
          @click="fitAll"
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
          </svg>
        </button>
        <button
          v-if="editable"
          type="button"
          class="canvas-tool"
          data-testid="auto-arrange"
          :aria-label="t('backoffice.pipelines.canvas.tools.tidy')"
          :title="t('backoffice.pipelines.canvas.tools.tidyTitle')"
          @click="arrange"
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="2" y="2.5" width="5" height="4" rx="1" />
            <rect x="9" y="9.5" width="5" height="4" rx="1" />
            <path d="M7 4.5h2.5a1 1 0 0 1 1 1v4" />
          </svg>
        </button>
      </div>
      <div class="absolute left-3 top-3 z-10 flex items-center gap-2">
        <slot name="topleft" />
      </div>
      <button
        v-if="editable"
        type="button"
        class="canvas-add absolute right-3 top-3 z-10"
        data-testid="open-picker"
        aria-haspopup="dialog"
        :aria-label="t('backoffice.pipelines.canvas.panel.title')"
        :title="t('backoffice.pipelines.canvas.panel.title')"
        @click="openPicker(selectedId === TRIGGER_ID ? '' : selectedId)"
      >
        <svg
          viewBox="0 0 16 16"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>
      <div
        class="pointer-events-none absolute left-1/2 top-3 z-10 flex max-w-[calc(100%-26rem)] -translate-x-1/2 justify-center"
      >
        <slot name="overlay" />
      </div>
      <div
        class="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2"
      >
        <p
          v-if="message"
          class="rounded-control text-body pointer-events-auto max-w-[min(36rem,calc(100vw-8rem))] px-3 py-2 font-bold shadow-[0_6px_16px_rgb(var(--color-ink)/0.12)]"
          :class="
            message.error
              ? 'bg-danger-soft text-danger'
              : 'bg-success-soft text-success'
          "
          :role="message.error ? 'alert' : 'status'"
          data-testid="canvas-message"
        >
          {{ message.text }}
        </p>
        <div class="pointer-events-auto">
          <slot name="bottom" />
        </div>
      </div>
      <div
        v-if="picker"
        class="absolute inset-y-0 right-0 z-20 w-[min(100%,22rem)]"
      >
        <NodesPanel
          :entries="entries"
          :after="picker.after"
          @add="
            (entry, asFinally) =>
              addEntry(entry, asFinally, { after: picker?.after })
          "
          @new-script="askNewScript"
          @close="picker = null"
        />
      </div>
      <NodeMenu
        v-if="menu"
        :step-id="menu.id"
        :x="menu.x"
        :y="menu.y"
        @choose="chooseMenu"
        @close="closeMenu"
      />
      <p
        v-if="!model.nodes.length"
        class="text-ink-muted absolute inset-0 flex items-center justify-center"
      >
        {{ t('backoffice.pipelines.canvas.empty') }}
      </p>
    </div>
    <DeleteStepDialog
      ref="deleteDialog"
      :step-id="deleting"
      :warning="warning"
      @confirm="confirmDelete"
    />
    <ConnectDialog
      v-if="connecting"
      ref="connectDialog"
      :model="model"
      :step-id="connecting"
      :error="connectError"
      @connect="onConnectForm"
      @disconnect="onDisconnectForm"
    />
    <NewScriptDialog
      ref="newScriptDialog"
      :default-name="newScriptName"
      :taken="scriptNames"
      @create="addNewScript"
    />
    <EdgeDialog
      ref="edgeDialog"
      :edge="removing"
      :error="removeError"
      @clear="confirmClear"
      @keep="confirmKeep"
    />
  </section>
</template>

<style>
.flow-canvas .vue-flow {
  color-scheme: inherit;
  background: rgb(var(--color-surface-muted));
  --xy-edge-stroke: rgb(var(--color-ink));
  --xy-edge-stroke-width: 1.5;
  --xy-edge-stroke-selected: rgb(var(--color-accent));
  --xy-edge-label-color: rgb(var(--color-ink));
  --xy-edge-label-background-color: rgb(var(--color-surface-muted));
  --xy-handle-background-color: rgb(var(--color-surface));
}

.flow-canvas .vue-flow__node {
  --xy-node-color: rgb(var(--color-ink));
}

.flow-canvas .flow-edge-dependency .vue-flow__edge-path {
  stroke: rgb(var(--color-ink-muted));
  stroke-width: 2;
}

.flow-canvas .flow-edge-wire .vue-flow__edge-path {
  stroke: var(--wire);
  stroke-width: 2.5;
}

.flow-canvas .flow-edge-condition .vue-flow__edge-path {
  stroke: rgb(var(--color-warning));
  stroke-width: 2;
}

.flow-canvas .flow-edge-trigger .vue-flow__edge-path {
  stroke: rgb(var(--color-warning));
  stroke-dasharray: 2 5;
  stroke-linecap: round;
}

.flow-canvas .flow-edge.is-dashed .vue-flow__edge-path {
  stroke-dasharray: 6 5;
}

.flow-canvas .vue-flow__edge.selected .vue-flow__edge-path,
.flow-canvas .vue-flow__edge:focus-visible .vue-flow__edge-path {
  stroke: rgb(var(--color-accent));
  stroke-width: 3.5;
}

.flow-canvas .vue-flow__edge-text {
  fill: rgb(var(--color-ink));
  font-size: 11px;
}

.flow-canvas .vue-flow__edge-textbg {
  fill: rgb(var(--color-surface-muted));
}

.flow-canvas .vue-flow__attribution {
  background: rgb(var(--color-surface));
}

.flow-canvas .vue-flow__attribution a {
  color: rgb(var(--color-ink-muted));
}

.canvas-tool {
  display: inline-flex;
  width: 2.25rem;
  height: 2.25rem;
  align-items: center;
  justify-content: center;
  color: rgb(var(--color-ink));
}

.canvas-tool + .canvas-tool {
  border-top: 1px solid rgb(var(--color-line));
}

.canvas-tool:hover,
.canvas-tool:focus-visible {
  background: rgb(var(--color-accent) / 0.12);
}

.canvas-add {
  display: inline-flex;
  width: 2.5rem;
  height: 2.5rem;
  align-items: center;
  justify-content: center;
  border: 1px solid rgb(var(--color-accent));
  border-radius: 0.5rem;
  background: rgb(var(--color-surface));
  color: rgb(var(--color-accent));
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
}

.canvas-add:hover,
.canvas-add:focus-visible {
  background: rgb(var(--color-accent) / 0.12);
}

@media (prefers-reduced-motion: reduce) {
  .flow-canvas * {
    animation: none !important;
    transition: none !important;
  }
}
</style>
