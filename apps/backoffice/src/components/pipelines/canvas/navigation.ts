export type Direction = 'left' | 'right' | 'up' | 'down'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const keys: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
}

export function directionOf(key: string): Direction | undefined {
  return keys[key]
}

// The nearest node in the direction of the arrow: the one that is furthest along the axis the
// least, and closest across it. Nothing when the arrow points off the graph.
export function neighbour(
  boxes: Map<string, Box>,
  from: string,
  direction: Direction,
): string | undefined {
  const origin = boxes.get(from)
  if (!origin) {
    return undefined
  }
  const horizontal = direction === 'left' || direction === 'right'
  const sign = direction === 'right' || direction === 'down' ? 1 : -1
  const centre = (box: Box) => ({
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
  })
  const here = centre(origin)
  let best: { id: string; score: number } | undefined
  for (const [id, box] of boxes) {
    if (id === from) {
      continue
    }
    const there = centre(box)
    const along = (horizontal ? there.x - here.x : there.y - here.y) * sign
    if (along <= 0) {
      continue
    }
    const across = Math.abs(horizontal ? there.y - here.y : there.x - here.x)
    const score = along + across * 2
    if (!best || score < best.score) {
      best = { id, score }
    }
  }
  return best?.id
}
