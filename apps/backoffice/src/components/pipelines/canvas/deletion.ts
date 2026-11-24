import { listReferences, type FlowDoc } from '../../../flowdoc/index.ts'

export interface DeletionWarning {
  // Places that keep naming the step's outputs and become validation problems.
  references: { stepId: string; path: string }[]
  // `after` entries naming the step; they go with it.
  afters: string[]
}

export function deletionWarning(flow: FlowDoc, id: string): DeletionWarning {
  const references = listReferences(flow)
    .filter(
      (reference) =>
        reference.ref.parts[0] === 'steps' &&
        reference.ref.parts[1] === id &&
        reference.stepId !== id,
    )
    .map(({ stepId, path }) => ({ stepId, path }))
  const afters = flow.graph.sources
    .filter((source) => source.kind === 'after' && source.from === id)
    .map((source) => source.to)
  return { references, afters }
}
