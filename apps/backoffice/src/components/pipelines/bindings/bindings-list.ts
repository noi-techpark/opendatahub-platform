import type { MessageKey } from '@opendatahub/i18n'
import type {
  Binding,
  BindingScope,
  Flow,
  FlowRunStatus,
} from '../../../composables/engine-types.ts'
import type { BindingFilter } from '../../../composables/use-engine.ts'
import { bindingRank } from './bindings.ts'
import { matchText, type Translate } from './binding-text.ts'

export interface BindingsFilter {
  flows: string[]
  scope: BindingScope | ''
  paused: boolean
  status: FlowRunStatus[]
  q: string
}

export const bindingScopes: BindingScope[] = [
  'rule',
  'dataset',
  'distribution',
  'all',
]

function words(name: string) {
  return `backoffice.pipelines.words.${name}` as MessageKey
}

export function scopeChoices(t: Translate) {
  return [
    { value: '' as const, label: t(words('scope.any')) },
    ...bindingScopes.map((value) => ({
      value,
      label: t(words(`scope.${value}`)),
    })),
  ]
}

export function isFiltered(filter: BindingsFilter) {
  return Boolean(
    filter.flows.length ||
    filter.scope ||
    filter.paused ||
    filter.status.length ||
    filter.q,
  )
}

// What the engine can filter: a single flow, scope or last status, and paused. A choice of
// several flows or statuses is narrowed in the browser, over what the engine answers.
export function serverFilter(filter: BindingsFilter): BindingFilter {
  return {
    ...(filter.flows.length === 1 ? { flow: filter.flows[0]! } : {}),
    ...(filter.scope ? { scope: filter.scope } : {}),
    ...(filter.paused ? { paused: true } : {}),
    ...(filter.status.length === 1 ? { lastStatus: filter.status[0]! } : {}),
  }
}

// The words a row says about what the binding applies to.
export function appliesTo(t: Translate, binding: Binding, flows: Flow[]) {
  if (binding.scope !== 'all') return matchText(t, binding)
  const target = flows.find((flow) => flow.name === binding.flow)?.target
  return t(words(target === 'catalog' ? 'theCatalog' : 'everyDataset'))
}

// A binding by its flow and what it applies to: "gtfs · Every distribution (GTFS, Static)".
export function bindingName(t: Translate, binding: Binding, flows: Flow[]) {
  return `${binding.flow} · ${appliesTo(t, binding, flows)}`
}

export function matchesFilter(
  t: Translate,
  binding: Binding,
  filter: BindingsFilter,
  flows: Flow[],
) {
  if (filter.flows.length > 1 && !filter.flows.includes(binding.flow))
    return false
  if (filter.status.length > 1) {
    const status = binding.lastRun?.status
    if (!status || !filter.status.includes(status)) return false
  }
  const needle = filter.q.trim().toLowerCase()
  if (!needle) return true
  return [binding.id, binding.flow, appliesTo(t, binding, flows)]
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

export function sortBindings(bindings: Binding[]) {
  return [...bindings].sort(
    (a, b) =>
      a.flow.localeCompare(b.flow) ||
      bindingRank(a) - bindingRank(b) ||
      a.id.localeCompare(b.id),
  )
}
