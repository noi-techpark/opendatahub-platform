import { setInput, type FlowDoc } from '../../../flowdoc/index.ts'
import { buildCanvasModel, typesFit } from './model.ts'
import type { CanvasNode, StepType } from './types.ts'

export interface Suggestion {
  input: string
  // The reference path, `steps.fetch.outputs.snapshot`.
  ref: string
  step: string
  output: string
}

// Steps the step waits for, nearest first (file order among equals).
function upstream(flow: FlowDoc, stepId: string): string[] {
  const found: string[] = []
  const seen = new Set<string>([stepId])
  let level = [stepId]
  while (level.length > 0) {
    const next: string[] = []
    for (const id of level) {
      for (const dependency of flow.graph.dependencies(id)) {
        if (!seen.has(dependency)) {
          seen.add(dependency)
          next.push(dependency)
        }
      }
    }
    found.push(...next)
    level = next
  }
  return found
}

// What an unset input takes from upstream: the nearest step that has an output of the name its
// type suggests (a required input without a suggestion looks for its own name) and a type that
// fits. Nothing is guessed beyond that.
export function suggestionsFor(
  flow: FlowDoc,
  target: CanvasNode,
  nodes: CanvasNode[],
): Suggestion[] {
  const order = upstream(flow, target.id)
  const found: Suggestion[] = []
  for (const port of target.inputs) {
    const wanted = port.suggest ?? (port.required ? port.name : undefined)
    if (port.set || !wanted || port.default) {
      continue
    }
    for (const id of order) {
      const output = nodes
        .find((node) => node.id === id)
        ?.outputs.find(
          (candidate) =>
            candidate.name === wanted && typesFit(candidate.type, port.type),
        )
      if (output) {
        found.push({
          input: port.name,
          ref: `steps.${id}.outputs.${output.name}`,
          step: id,
          output: output.name,
        })
        break
      }
    }
  }
  return found
}

export interface Suggested {
  flow: FlowDoc
  mapped: Suggestion[]
}

// Writes the suggestions of a step into its inputs; a step that is not in the flow, or has none,
// changes nothing.
export function applySuggestions(
  flow: FlowDoc,
  stepTypes: StepType[],
  stepId: string,
): Suggested {
  const model = buildCanvasModel(flow, stepTypes)
  const target = model.nodes.find((node) => node.id === stepId)
  if (!target) {
    return { flow, mapped: [] }
  }
  const mapped = suggestionsFor(flow, target, model.nodes)
  let next = flow
  for (const suggestion of mapped) {
    next = setInput(next, stepId, suggestion.input, { ref: suggestion.ref })
  }
  return { flow: next, mapped }
}
