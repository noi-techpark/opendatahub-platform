import { connect, setInput, type FlowDoc } from '../../../flowdoc/index.ts'
import type { Translate } from '../bindings/binding-text.ts'
import { ConnectionRefused, checkConnection, typesFit } from './model.ts'
import { applySuggestions } from './suggest.ts'
import type { CanvasEdge, CanvasModel, EdgeReason, StepType } from './types.ts'

export interface Connected {
  flow: FlowDoc
  // The inputs of the target that took an upstream output on their own.
  mapped: string[]
}

// Makes `to` wait for `from`, and fills the inputs of `to` that have nothing yet from the nearest
// upstream output their type suggests.
export function connectSteps(
  flow: FlowDoc,
  model: CanvasModel,
  stepTypes: StepType[],
  from: string,
  to: string,
): Connected {
  checkConnection(model, from, to)
  const next = connect(flow, { from, to })
  const suggested = applySuggestions(next, stepTypes, to)
  return {
    flow: suggested.flow,
    mapped: suggested.mapped.map((item) => item.input),
  }
}

// Sends one output of `from` into one input of `to`; the typed sockets decide, nothing is guessed.
export function connectSockets(
  flow: FlowDoc,
  model: CanvasModel,
  from: string,
  output: string,
  to: string,
  input: string,
): FlowDoc {
  checkConnection(model, from, to)
  const source = model.nodes.find((node) => node.id === from)
  const target = model.nodes.find((node) => node.id === to)
  const out = source?.outputs.find((port) => port.name === output)
  const into = target?.inputs.find((port) => port.name === input)
  if (out && into && !typesFit(out.type, into.type)) {
    throw new ConnectionRefused(
      `${out.label} is a ${out.type} and ${into.label} takes a ${into.type}.`,
      {
        key: 'backoffice.pipelines.canvas.refused.types',
        params: {
          output: out.label,
          have: out.type ?? '',
          input: into.label,
          want: into.type ?? '',
        },
      },
    )
  }
  return setInput(flow, to, input, {
    ref: `steps.${from}.outputs.${output}`,
  })
}

// The places of the target, other than `after`, that make it depend on the source.
export function referencesOf(edge: CanvasEdge): EdgeReason[] {
  return edge.reasons.filter((reason) => reason.kind !== 'after')
}

export function describeReason(t: Translate, reason: EdgeReason): string {
  if (reason.kind === 'with') {
    return reason.via
      ? t('backoffice.pipelines.canvas.reason.inputVia', {
          input: reason.input,
          via: reason.via,
        })
      : t('backoffice.pipelines.canvas.reason.input', { input: reason.input })
  }
  if (reason.kind === 'items') {
    return t('backoffice.pipelines.canvas.reason.items')
  }
  return t(
    reason.kind === 'when'
      ? 'backoffice.pipelines.canvas.reason.when'
      : 'backoffice.pipelines.canvas.reason.stopIf',
  )
}
