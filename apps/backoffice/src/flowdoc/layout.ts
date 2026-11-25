import { isMap } from 'yaml'
import { assertEditable, nodeAt, type FlowDoc } from './document.ts'
import { commit, removeEntry, setEntry, type Patch } from './patch.ts'

export interface Point {
  x: number
  y: number
}

// Where the canvas draws the nodes: the optional top-level `layout` of the flow. The engine
// ignores it; a step or the trigger without an entry is placed by the automatic layout.
export interface Layout {
  nodes: Record<string, Point>
  trigger?: Point
}

export interface LayoutChange {
  nodes?: Record<string, Point>
  trigger?: Point
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pointOf(value: unknown): Point | undefined {
  if (!isObject(value)) {
    return undefined
  }
  const { x, y } = value
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return undefined
  }
  return { x: Math.round(x), y: Math.round(y) }
}

function rounded(point: Point): Point {
  return { x: Math.round(point.x), y: Math.round(point.y) }
}

function samePoint(a: Point | undefined, b: Point): boolean {
  return a !== undefined && a.x === b.x && a.y === b.y
}

// The positions the document holds; entries that are not a pair of numbers are ignored.
export function layoutOf(flow: FlowDoc): Layout {
  const raw = flow.definition?.layout
  const nodes: Record<string, Point> = {}
  if (!isObject(raw)) {
    return { nodes }
  }
  if (isObject(raw.nodes)) {
    for (const [id, value] of Object.entries(raw.nodes)) {
      const point = pointOf(value)
      if (point) {
        nodes[id] = point
      }
    }
  }
  const trigger = pointOf(raw.trigger)
  return trigger ? { nodes, trigger } : { nodes }
}

function layoutIsMap(flow: FlowDoc): boolean {
  return isMap(nodeAt(flow, ['layout']))
}

function nodesAreMap(flow: FlowDoc): boolean {
  return isMap(nodeAt(flow, ['layout', 'nodes']))
}

function changes(flow: FlowDoc, change: LayoutChange) {
  const have = layoutOf(flow)
  const nodes: Record<string, Point> = {}
  for (const [id, point] of Object.entries(change.nodes ?? {})) {
    const next = rounded(point)
    if (!samePoint(have.nodes[id], next)) {
      nodes[id] = next
    }
  }
  const trigger =
    change.trigger && !samePoint(have.trigger, rounded(change.trigger))
      ? rounded(change.trigger)
      : undefined
  return { nodes, trigger }
}

// Sets the given positions and keeps every other entry as it is. Only the lines of the entries
// that change are touched, and a position that already holds is not written again.
export function setLayout(flow: FlowDoc, change: LayoutChange): FlowDoc {
  assertEditable(flow)
  const { nodes, trigger } = changes(flow, change)
  const ids = Object.keys(nodes)
  if (ids.length === 0 && trigger === undefined) {
    return flow
  }
  if (!layoutIsMap(flow)) {
    const value: Record<string, unknown> = {}
    if (trigger) {
      value.trigger = trigger
    }
    if (ids.length > 0) {
      value.nodes = nodes
    }
    return commit(flow, setEntry(flow, [], 'layout', value))
  }
  const patches: Patch[] = []
  if (ids.length > 0 && nodesAreMap(flow)) {
    for (const id of ids) {
      patches.push(...setEntry(flow, ['layout', 'nodes'], id, nodes[id]))
    }
  } else if (ids.length > 0) {
    patches.push(...setEntry(flow, ['layout'], 'nodes', nodes))
  }
  // After the nodes: both can append at the same offset, and the deeper entries must come first.
  if (trigger) {
    patches.push(...setEntry(flow, ['layout'], 'trigger', trigger))
  }
  return commit(flow, patches)
}

// Removes the entry of one step; the section goes with its last entry.
export function dropLayoutNode(flow: FlowDoc, id: string): FlowDoc {
  if (!(id in layoutOf(flow).nodes) || !nodesAreMap(flow)) {
    return flow
  }
  return commit(flow, removeEntry(flow, ['layout', 'nodes'], id))
}

export function dropLayoutTrigger(flow: FlowDoc): FlowDoc {
  if (layoutOf(flow).trigger === undefined || !layoutIsMap(flow)) {
    return flow
  }
  return commit(flow, removeEntry(flow, ['layout'], 'trigger'))
}

// Makes the section equal to `layout`: every position given is set and every other entry goes.
export function replaceLayout(flow: FlowDoc, layout: Layout): FlowDoc {
  assertEditable(flow)
  let current = flow
  for (const id of Object.keys(layoutOf(flow).nodes)) {
    if (!(id in layout.nodes)) {
      current = dropLayoutNode(current, id)
    }
  }
  if (layout.trigger === undefined) {
    current = dropLayoutTrigger(current)
  }
  return setLayout(current, {
    nodes: layout.nodes,
    ...(layout.trigger ? { trigger: layout.trigger } : {}),
  })
}

export function clearLayout(flow: FlowDoc): FlowDoc {
  assertEditable(flow)
  return commit(flow, removeEntry(flow, [], 'layout'))
}
