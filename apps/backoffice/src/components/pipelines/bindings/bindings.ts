import type { MessageKey } from '@opendatahub/i18n'
import type {
  Binding,
  BindingInput,
  BindingSchedule,
} from '../../../composables/engine-types.ts'
import { idWords as idText } from './binding-text.ts'
import { english } from './english.ts'

// How specific a binding is, which decides what wins for a distribution: `all` is the least, then
// rules by what they match, then the bindings of one dataset, then one distribution's own.
export function bindingRank(binding: Pick<Binding, 'scope' | 'match'>) {
  if (binding.scope === 'distribution') return 8
  if (binding.scope === 'all') return -1
  const matched =
    (binding.match?.standard ? 2 : 0) + (binding.match?.nature ? 1 : 0)
  return binding.scope === 'dataset' ? 4 + matched : matched
}

// The engine's pause texts read a binding by its id and do not take a translator.
export function idWords(id: string): string {
  return idText(english, id)
}

export type ScheduleUnit = 'minutes' | 'hours' | 'days'

export interface ScheduleParts {
  mode: 'every' | 'manual'
  count: string
  unit: ScheduleUnit
}

const unitSeconds: Record<ScheduleUnit, number> = {
  minutes: 60,
  hours: 3_600,
  days: 86_400,
}

// A schedule as the form edits it; a binding that does not exist yet starts at one day.
export function scheduleParts(
  schedule: BindingSchedule | null | undefined,
): ScheduleParts {
  if (schedule === null) return { mode: 'manual', count: '1', unit: 'days' }
  if (schedule === undefined) return { mode: 'every', count: '1', unit: 'days' }
  const unit =
    (['days', 'hours', 'minutes'] as const).find(
      (name) => schedule.everySeconds % unitSeconds[name] === 0,
    ) ?? 'minutes'
  return {
    mode: 'every',
    count: String(Math.round(schedule.everySeconds / unitSeconds[unit])),
    unit,
  }
}

export type ScheduleProblem = Extract<
  MessageKey,
  `backoffice.pipelines.bindings.schedule.${string}`
>

export function scheduleProblem(parts: ScheduleParts): ScheduleProblem | '' {
  if (parts.mode === 'manual') return ''
  const text = String(parts.count)
  const count = Number(text)
  if (!text.trim() || !Number.isInteger(count) || count < 1)
    return 'backoffice.pipelines.bindings.schedule.whole'
  if (count * unitSeconds[parts.unit] < 60)
    return 'backoffice.pipelines.bindings.schedule.tooShort'
  return ''
}

// The schedule to save: null for manual runs only, undefined while the form is not valid.
export function scheduleFromParts(
  parts: ScheduleParts,
): BindingSchedule | null | undefined {
  if (parts.mode === 'manual') return null
  if (scheduleProblem(parts)) return undefined
  return { everySeconds: Number(parts.count) * unitSeconds[parts.unit] }
}

export function bindingInputOf(
  binding: Binding,
  changes: Partial<
    Pick<
      BindingInput,
      'params' | 'schedule' | 'pinnedRevision' | 'scriptPins' | 'enabled'
    >
  >,
): BindingInput {
  const merged = { ...binding, ...changes }
  const input: BindingInput = {
    scope: binding.scope,
    flow: binding.flow,
    params: merged.params,
    schedule: merged.schedule,
    enabled: merged.enabled,
    version: binding.version,
  }
  if (binding.match) input.match = binding.match
  if (binding.datasetId) input.datasetId = binding.datasetId
  if (binding.distributionId) input.distributionId = binding.distributionId
  if (merged.pinnedRevision) input.pinnedRevision = merged.pinnedRevision
  if (merged.scriptPins && Object.keys(merged.scriptPins).length)
    input.scriptPins = merged.scriptPins
  return input
}

export type DiffKind = 'file' | 'hunk' | 'add' | 'remove' | 'context'

export interface DiffLine {
  kind: DiffKind
  text: string
}

export function parseUnifiedDiff(unified: string): DiffLine[] {
  const lines = unified.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines.map((text) => {
    if (text.startsWith('---') || text.startsWith('+++'))
      return { kind: 'file', text }
    if (text.startsWith('@@')) return { kind: 'hunk', text }
    if (text.startsWith('+')) return { kind: 'add', text }
    if (text.startsWith('-')) return { kind: 'remove', text }
    return { kind: 'context', text }
  })
}

export function paramsSummary(params: Record<string, unknown>) {
  return Object.entries(params).map(([name, value]) => ({
    name,
    text: typeof value === 'string' ? value : JSON.stringify(value),
  }))
}

// The pins to send: a script left on the active revision has none.
export function pinsToSave(
  chosen: Record<string, string>,
): Record<string, number> | undefined {
  const pins = Object.fromEntries(
    Object.entries(chosen)
      .filter(([, revision]) => revision !== '')
      .map(([script, revision]) => [script, Number(revision)]),
  )
  return Object.keys(pins).length ? pins : undefined
}

export function pinChoices(
  pins: Record<string, number> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(pins ?? {}).map(([script, revision]) => [
      script,
      String(revision),
    ]),
  )
}
