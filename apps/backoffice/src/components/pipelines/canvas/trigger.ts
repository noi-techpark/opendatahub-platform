import type { Binding } from '../../../composables/engine-types.ts'
import {
  matchText,
  scheduleText,
  type Translate,
} from '../bindings/binding-text.ts'
import type { TriggerSummary } from './types.ts'

const SHOWN = 4

// The flows whose runs start this one: `on: [{afterRun: {flows: [...]}}]`.
export function afterRunFlows(
  definition: Record<string, unknown> | null | undefined,
): string[] {
  const on = definition?.on
  if (!Array.isArray(on)) {
    return []
  }
  const found: string[] = []
  for (const trigger of on) {
    const after =
      typeof trigger === 'object' && trigger !== null
        ? (trigger as { afterRun?: { flows?: unknown } }).afterRun
        : undefined
    if (after && Array.isArray(after.flows)) {
      for (const name of after.flows) {
        if (typeof name === 'string') {
          found.push(name)
        }
      }
    }
  }
  return found
}

export function bindingLine(t: Translate, binding: Binding): string {
  return t(
    binding.enabled
      ? 'backoffice.pipelines.canvas.trigger.line'
      : 'backoffice.pipelines.canvas.trigger.lineDisabled',
    {
      match: matchText(t, binding),
      schedule: scheduleText(t, binding.schedule).toLocaleLowerCase(),
    },
  )
}

// What starts the flow, in the words of the trigger node.
export function triggerSummary(
  t: Translate,
  bindings: Binding[],
  definition: Record<string, unknown> | null | undefined,
): TriggerSummary {
  const lines = bindings.map((binding) => bindingLine(t, binding))
  const after = afterRunFlows(definition)
  if (after.length > 0) {
    lines.push(
      t('backoffice.pipelines.canvas.trigger.afterRun', {
        flows: after.join(', '),
      }),
    )
  }
  const shown = lines.slice(0, SHOWN)
  if (lines.length > SHOWN) {
    shown.push(
      t('backoffice.pipelines.canvas.trigger.more', {
        count: lines.length - SHOWN,
      }),
    )
  }
  return { lines: shown, empty: lines.length === 0 }
}
