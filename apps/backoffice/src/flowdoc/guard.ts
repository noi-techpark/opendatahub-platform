import { FlowEditError, type FlowDoc } from './document.ts'
import { cycleName } from './graph.ts'
import { flowSay } from './say.ts'

function finallyViolations(flow: FlowDoc): Map<string, string> {
  const found = new Map<string, string>()
  for (const edge of flow.graph.edges) {
    if (flow.graph.isFinally(edge.from) && !flow.graph.isFinally(edge.to)) {
      found.set(`${edge.from}>${edge.to}`, edge.path)
    }
  }
  return found
}

// Rejects an edit that closed a dependency loop the flow did not have before, or that made a
// step that is not a finally step wait for one that is.
export function guardDependencies(before: FlowDoc, after: FlowDoc): FlowDoc {
  const known = new Set(before.graph.cycles.map(cycleName))
  const added = after.graph.cycles.find(
    (cycle) => !known.has(cycle.steps.join()) && !known.has(cycleName(cycle)),
  )
  if (added) {
    throw new FlowEditError(
      'cycle',
      cycleName(added),
      flowSay('cycle', {
        loop: [...added.steps, added.steps[0]].join(' -> '),
      }),
    )
  }
  const existing = finallyViolations(before)
  for (const key of finallyViolations(after).keys()) {
    if (!existing.has(key)) {
      const [from, to] = key.split('>')
      throw new FlowEditError(
        'invalid',
        `step "${to}" cannot wait for finally step "${from}"; only finally steps may`,
        flowSay('finallyOrder', { to: to!, from: from! }),
      )
    }
  }
  return after
}

export function requireInteger(
  name: string,
  value: unknown,
  bounds: { min: number; max: number },
): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new FlowEditError(
      'invalid',
      `${name} must be an integer`,
      flowSay('mustBeInteger', { name }),
    )
  }
  if (value < bounds.min || value > bounds.max) {
    throw new FlowEditError(
      'invalid',
      `${name} must be between ${bounds.min} and ${bounds.max}, found ${value}`,
      flowSay('outOfRange', { name, ...bounds, found: value }),
    )
  }
  return value
}
