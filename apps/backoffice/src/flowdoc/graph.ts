import { parseRef, parseTemplate, templateRefs, type Ref } from './ref.ts'

// `items` is the list a forEach step fans out over.
export type UseKind = 'with' | 'items' | 'when' | 'stopIf'

// One string of the definition that can hold references, with where it came from.
export interface ValueUse {
  step: number
  path: string
  kind: UseKind
  input: string
  // True when the string is the whole value of its `with` key, not nested in a list or mapping.
  top: boolean
  value: string
}

export interface Edge {
  from: string
  to: string
  // The referenced output; empty for an `after` or condition-only edge.
  via: string
  // Where the first reference sits in the document.
  path: string
}

export interface Cycle {
  steps: string[]
  edge: Edge
}

// Every reference or `after` entry that produces a dependency, kept apart from the deduplicated
// edges so a disconnect can find all of them.
export interface EdgeSource {
  from: string
  to: string
  via: string
  path: string
  kind: UseKind | 'after'
  input: string
  top: boolean
}

type Loose = Record<string, unknown>

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sortedKeys(value: Loose): string[] {
  return Object.keys(value).sort()
}

function joinKey(path: string, key: string): string {
  return path === '' ? key : `${path}.${key}`
}

function joinIndex(path: string, index: number): string {
  return `${path}[${index}]`
}

export function cycleName(cycle: Cycle): string {
  return `cycle: ${cycle.steps.join(' -> ')} -> ${cycle.steps[0]}`
}

function stepsOf(definition: unknown): Loose[] {
  if (!isObject(definition) || !Array.isArray(definition.steps)) {
    return []
  }
  return definition.steps.map((step) => (isObject(step) ? step : {}))
}

export function stepId(step: Loose): string {
  return typeof step.id === 'string' ? step.id : ''
}

export function isFinallyStep(step: Loose): boolean {
  return step.finally === true
}

function conditionsOf(step: Loose, key: 'when' | 'stopIf'): Loose[] {
  const value = step[key]
  if (!Array.isArray(value)) {
    return []
  }
  return value.map((item) => (isObject(item) ? item : {}))
}

// `after` keeps only the strings, so an index in a path counts strings only.
export function afterOf(step: Loose): string[] {
  if (!Array.isArray(step.after)) {
    return []
  }
  return step.after.filter((item): item is string => typeof item === 'string')
}

function walkValue(
  uses: ValueUse[],
  value: unknown,
  path: string,
  template: Omit<ValueUse, 'path' | 'value'>,
): void {
  if (typeof value === 'string') {
    uses.push({ ...template, path, value })
  } else if (Array.isArray(value)) {
    value.forEach((item, i) =>
      walkValue(uses, item, joinIndex(path, i), { ...template, top: false }),
    )
  } else if (isObject(value)) {
    for (const key of sortedKeys(value)) {
      walkValue(uses, value[key], joinKey(path, key), {
        ...template,
        top: false,
      })
    }
  }
}

// Every string of every step that can contain a reference: `with` leaves and condition fields. Paths match the validation problems' paths.
export function scanUses(definition: unknown): ValueUse[] {
  const uses: ValueUse[] = []
  stepsOf(definition).forEach((step, i) => {
    const base = joinIndex('steps', i)
    if (isObject(step.with)) {
      for (const key of sortedKeys(step.with)) {
        walkValue(uses, step.with[key], joinKey(joinKey(base, 'with'), key), {
          step: i,
          kind: 'with',
          input: key,
          top: true,
        })
      }
    }
    if (isObject(step.forEach) && typeof step.forEach.items === 'string') {
      uses.push({
        step: i,
        path: joinKey(joinKey(base, 'forEach'), 'items'),
        kind: 'items',
        input: '',
        top: true,
        value: step.forEach.items,
      })
    }
    for (const kind of ['when', 'stopIf'] as const) {
      conditionsOf(step, kind).forEach((condition, c) => {
        uses.push({
          step: i,
          path: joinKey(joinIndex(joinKey(base, kind), c), 'field'),
          kind,
          input: '',
          top: true,
          value: typeof condition.field === 'string' ? condition.field : '',
        })
      })
    }
  })
  return uses
}

// Parses a use into references: a template for strings, a bare path for condition fields.
// A malformed one yields none; validation reports it.
export function useRefs(use: ValueUse): Ref[] {
  try {
    if (use.kind === 'when' || use.kind === 'stopIf') {
      return [parseRef(use.value)]
    }
    return templateRefs(parseTemplate(use.value))
  } catch {
    return []
  }
}

function containsId(ids: string[] | undefined, id: string): boolean {
  return ids !== undefined && ids.includes(id)
}

export class StepGraph {
  // Step ids in file order, duplicates dropped.
  readonly steps: string[] = []
  readonly edges: Edge[] = []
  readonly sources: EdgeSource[] = []
  // A topological order with ties broken by file order; null when the graph has a cycle.
  order: string[] | null = null
  cycles: Cycle[] = []

  private readonly index = new Map<string, number>()
  private readonly finallySteps = new Set<string>()
  private readonly deps = new Map<string, string[]>()
  private readonly dependentsOf = new Map<string, string[]>()

  constructor(definition: unknown) {
    const steps = stepsOf(definition)
    steps.forEach((step, i) => {
      const id = stepId(step)
      if (this.index.has(id)) {
        return
      }
      this.index.set(id, i)
      if (isFinallyStep(step)) {
        this.finallySteps.add(id)
      }
      this.steps.push(id)
    })
    const seen = new Set<string>()
    const add = (edge: Edge, source: EdgeSource) => {
      if (!this.index.has(edge.from)) {
        return
      }
      this.sources.push(source)
      const key = `${edge.from}\u0000${edge.to}\u0000${edge.via}`
      if (seen.has(key)) {
        return
      }
      seen.add(key)
      this.edges.push(edge)
    }
    for (const use of scanUses(definition)) {
      const to = stepId(steps[use.step]!)
      for (const ref of useRefs(use)) {
        const { parts } = ref
        if (
          parts.length < 4 ||
          parts[0] !== 'steps' ||
          parts[2] !== 'outputs'
        ) {
          continue
        }
        if (parts[1] === to && use.kind === 'stopIf') {
          continue
        }
        const via = use.kind === 'with' || use.kind === 'items' ? parts[3]! : ''
        add(
          { from: parts[1]!, to, via, path: use.path },
          {
            from: parts[1]!,
            to,
            via,
            path: use.path,
            kind: use.kind,
            input: use.input,
            top: use.top,
          },
        )
      }
    }
    steps.forEach((step, i) => {
      afterOf(step).forEach((from, j) => {
        const path = joinIndex(joinKey(joinIndex('steps', i), 'after'), j)
        const to = stepId(step)
        add(
          { from, to, via: '', path },
          { from, to, via: '', path, kind: 'after', input: '', top: true },
        )
      })
    })
    this.finish()
  }

  private finish(): void {
    const withVia = new Set<string>()
    for (const edge of this.edges) {
      if (edge.via !== '') {
        withVia.add(`${edge.from}\u0000${edge.to}`)
      }
    }
    const kept = this.edges.filter(
      (edge) => edge.via !== '' || !withVia.has(`${edge.from}\u0000${edge.to}`),
    )
    kept.sort((x, y) => {
      const to = this.position(x.to) - this.position(y.to)
      if (to !== 0) {
        return to
      }
      const from = this.position(x.from) - this.position(y.from)
      if (from !== 0) {
        return from
      }
      return x.via < y.via ? -1 : x.via > y.via ? 1 : 0
    })
    this.edges.length = 0
    this.edges.push(...kept)
    for (const edge of this.edges) {
      if (!containsId(this.deps.get(edge.to), edge.from)) {
        this.deps.set(edge.to, [...(this.deps.get(edge.to) ?? []), edge.from])
      }
      if (!containsId(this.dependentsOf.get(edge.from), edge.to)) {
        this.dependentsOf.set(edge.from, [
          ...(this.dependentsOf.get(edge.from) ?? []),
          edge.to,
        ])
      }
    }
    for (const map of [this.deps, this.dependentsOf]) {
      for (const ids of map.values()) {
        ids.sort((a, b) => this.position(a) - this.position(b))
      }
    }
    this.order = this.topologicalOrder()
    if (this.order === null && this.steps.length > 0) {
      this.cycles = this.findCycles()
    }
  }

  private position(id: string): number {
    return this.index.get(id) ?? -1
  }

  // Kahn's algorithm, always taking the ready step that comes first in the file.
  private topologicalOrder(): string[] | null {
    const remaining = new Map<string, number>()
    for (const id of this.steps) {
      remaining.set(id, this.dependencies(id).length)
    }
    const done = new Set<string>()
    const order: string[] = []
    while (order.length < this.steps.length) {
      const next = this.steps.find(
        (id) => !done.has(id) && remaining.get(id) === 0,
      )
      if (next === undefined) {
        return null
      }
      done.add(next)
      order.push(next)
      for (const dependent of this.dependents(next)) {
        remaining.set(dependent, (remaining.get(dependent) ?? 0) - 1)
      }
    }
    return order
  }

  // One shortest cycle per strongly connected component, starting at the component's first step.
  private findCycles(): Cycle[] {
    const cycles: Cycle[] = []
    for (const component of this.components()) {
      const start = component[0]
      const inside = new Set(component)
      const path = this.shortestLoop(start!, inside)
      if (path === null) {
        continue
      }
      const last = path[path.length - 1]
      const closing = this.edges.find(
        (edge) => edge.from === last && edge.to === start,
      )
      cycles.push({
        steps: path,
        edge: closing ?? { from: '', to: '', via: '', path: '' },
      })
    }
    return cycles
  }

  private shortestLoop(start: string, inside: Set<string>): string[] | null {
    const previous = new Map<string, string>()
    const queue = [start]
    while (queue.length > 0) {
      const current = queue.shift() as string
      for (const next of this.dependents(current)) {
        if (!inside.has(next)) {
          continue
        }
        if (next === start) {
          const path = [current]
          while (path[0] !== start) {
            path.unshift(previous.get(path[0]!) as string)
          }
          return path
        }
        if (!previous.has(next)) {
          previous.set(next, current)
          queue.push(next)
        }
      }
    }
    return null
  }

  // The strongly connected components that contain a cycle (Tarjan), each sorted by file order
  // and the list sorted by its first step.
  private components(): string[][] {
    const states = new Map<string, { index: number; low: number }>()
    const stack: string[] = []
    const onStack = new Set<string>()
    const result: string[][] = []
    let counter = 0
    const connect = (id: string): void => {
      const current = { index: counter, low: counter }
      states.set(id, current)
      counter++
      stack.push(id)
      onStack.add(id)
      for (const next of this.dependents(id)) {
        const other = states.get(next)
        if (other === undefined) {
          connect(next)
          current.low = Math.min(
            current.low,
            (states.get(next) as typeof current).low,
          )
        } else if (onStack.has(next)) {
          current.low = Math.min(current.low, other.index)
        }
      }
      if (current.low !== current.index) {
        return
      }
      const component: string[] = []
      for (;;) {
        const top = stack.pop() as string
        onStack.delete(top)
        component.push(top)
        if (top === id) {
          break
        }
      }
      if (component.length > 1 || this.dependents(id).includes(id)) {
        component.sort((a, b) => this.position(a) - this.position(b))
        result.push(component)
      }
    }
    for (const id of this.steps) {
      if (!states.has(id)) {
        connect(id)
      }
    }
    result.sort((a, b) => this.position(a[0]!) - this.position(b[0]!))
    return result
  }

  // The steps id waits for, in file order.
  dependencies(id: string): string[] {
    return this.deps.get(id) ?? []
  }

  // The steps that wait for id, in file order.
  dependents(id: string): string[] {
    return this.dependentsOf.get(id) ?? []
  }

  has(id: string): boolean {
    return this.index.has(id)
  }

  // A finally step runs after every other step has ended.
  isFinally(id: string): boolean {
    return this.finallySteps.has(id)
  }

  // The given steps and everything downstream, in topological order (file order when cyclic).
  descendants(...ids: string[]): string[] {
    const reached = new Set<string>()
    const queue = [...ids]
    while (queue.length > 0) {
      const current = queue.shift() as string
      if (reached.has(current)) {
        continue
      }
      reached.add(current)
      queue.push(...this.dependents(current))
    }
    return (this.order ?? this.steps).filter((id) => reached.has(id))
  }

  // Steps that reach `to` through dependencies, `to` excluded.
  ancestors(to: string): string[] {
    const reached = new Set<string>()
    const queue = [...this.dependencies(to)]
    while (queue.length > 0) {
      const current = queue.shift() as string
      if (reached.has(current)) {
        continue
      }
      reached.add(current)
      queue.push(...this.dependencies(current))
    }
    return this.steps.filter((id) => reached.has(id))
  }
}

export function buildGraph(definition: unknown): StepGraph {
  return new StepGraph(definition)
}
