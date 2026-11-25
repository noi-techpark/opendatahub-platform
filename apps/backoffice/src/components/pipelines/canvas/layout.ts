import { NODE_HEIGHT, NODE_WIDTH } from './model.ts'
import type { CanvasModel } from './types.ts'

export interface Position {
  x: number
  y: number
}

export type Positions = Map<string, Position>

export const LAYER_GAP = 80
export const ROW_GAP = 36

interface Box {
  id: string
  width: number
  height: number
  finally: boolean
}

// The trigger is laid out like a step that comes first.
function boxes(model: CanvasModel): Box[] {
  const nodes = model.nodes.map((node) => ({
    id: node.id,
    width: node.width,
    height: node.height,
    finally: node.finally,
  }))
  return model.trigger
    ? [
        {
          id: model.trigger.id,
          width: model.trigger.width,
          height: model.trigger.height,
          finally: false,
        },
        ...nodes,
      ]
    : nodes
}

// Columns by dependency depth, rows in file order: shown at once and kept when ELK fails. The
// finally steps start in the column after the last of the others: they run once those have ended.
export function columnLayout(model: CanvasModel): Positions {
  const depths = new Map<string, number>()
  const incoming = new Map<string, string[]>()
  for (const edge of model.edges) {
    incoming.set(edge.to, [...(incoming.get(edge.to) ?? []), edge.from])
  }
  const all = boxes(model)
  const finalIds = new Set(
    all.filter((node) => node.finally).map((node) => node.id),
  )
  let floor = 0
  const depth = (id: string, trail: Set<string>): number => {
    const known = depths.get(id)
    if (known !== undefined) {
      return known
    }
    if (trail.has(id)) {
      return 0
    }
    trail.add(id)
    const deepest = (incoming.get(id) ?? []).reduce(
      (most, from) => Math.max(most, depth(from, trail) + 1),
      finalIds.has(id) ? floor : 0,
    )
    trail.delete(id)
    depths.set(id, deepest)
    return deepest
  }
  for (const node of all) {
    if (!finalIds.has(node.id)) {
      floor = Math.max(floor, depth(node.id, new Set()) + 1)
    }
  }
  const columns = new Map<number, number>()
  const positions: Positions = new Map()
  const widest = Math.max(0, ...all.map((node) => node.width))
  for (const node of all) {
    const column = depth(node.id, new Set())
    const top = columns.get(column) ?? 0
    positions.set(node.id, { x: column * (widest + LAYER_GAP), y: top })
    columns.set(column, top + node.height + ROW_GAP)
  }
  return positions
}

// Identifies what a layout depends on, so a change of selection or status never moves a node.
export function layoutKey(model: CanvasModel): string {
  return JSON.stringify([
    boxes(model).map((node) => [
      node.id,
      node.width,
      node.height,
      node.finally,
    ]),
    model.edges.map((edge) => [edge.from, edge.to]),
  ])
}

// ELK layered layout, left to right. The result places nodes the document has no position for,
// and "Auto-arrange" writes it into the document.
export async function elkLayout(model: CanvasModel): Promise<Positions> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  const elk = new ELK()
  const seen = new Set<string>()
  const edges = model.edges.filter((edge) => {
    const key = `${edge.from}>${edge.to}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
  const graph = await elk.layout({
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.spacing.nodeNode': String(ROW_GAP),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER_GAP),
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.edgeRouting': 'POLYLINE',
      'elk.partitioning.activate': 'true',
    },
    children: boxes(model).map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
      layoutOptions: {
        'elk.partitioning.partition': node.finally ? '1' : '0',
      },
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      sources: [edge.from],
      targets: [edge.to],
    })),
  })
  const positions: Positions = new Map()
  for (const child of graph.children ?? []) {
    positions.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 })
  }
  return positions
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

// The first spot at or below `at` where a box of this size touches none of the others.
export function freeSpot(
  taken: Rect[],
  at: Position,
  size: { width: number; height: number },
  step = 20,
): Position {
  let y = at.y
  for (let tries = 0; tries < 200; tries++) {
    const box = { x: at.x, y, ...size }
    if (!taken.some((other) => overlaps(box, other))) {
      break
    }
    y += step
  }
  return { x: at.x, y }
}

const GRID = 20

function onGrid(value: number): number {
  return Math.round(value / GRID) * GRID
}

// Where a step added after `parent` goes: to its right, in the free row nearest to it. The spot
// is on the grid the canvas snaps to, so snapping it later moves nothing into a neighbour.
export function spotAfter(
  parent: Rect,
  taken: Rect[],
  size = { width: NODE_WIDTH, height: NODE_HEIGHT * 2 },
): Position {
  return freeSpot(
    taken,
    {
      x: onGrid(parent.x + parent.width + LAYER_GAP),
      y: onGrid(parent.y),
    },
    size,
    GRID,
  )
}
