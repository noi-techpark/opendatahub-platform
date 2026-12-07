import type { MessageKey } from '@opendatahub/i18n'
import type { DatasetSummary, Nature } from '../../../api/types.ts'
import type {
  Binding,
  DatasetFlows,
  EffectiveFlow,
  Flow,
  FlowRunStatus,
  Pause,
} from '../../../composables/engine-types.ts'
import { runStatuses } from '../../../composables/engine-filters.ts'
import { labelIn } from '../../../catalog/text.ts'
import { bindingRank } from '../bindings/bindings.ts'
import { idWords, matchText, type Translate } from '../bindings/binding-text.ts'
import { appliesTo } from '../bindings/bindings-list.ts'

export type LastStatus = FlowRunStatus | 'none'
export type Sort = 'id' | 'next'

export interface DatasetFilter {
  q: string
  standard: string
  nature: Nature | ''
  flow: string
  status: LastStatus | ''
  pausedOnly: boolean
  // Datasets no flow applies to.
  withoutFlows: boolean
  sort: Sort
}

export function statusChoices(t: Translate) {
  return [
    {
      value: '' as LastStatus | '',
      label: t('backoffice.pipelines.engineDatasets.anyLastRun'),
    },
    ...runStatuses.map((value) => ({
      value: value as LastStatus | '',
      label: t(`backoffice.pipelines.status.run.${value}` as MessageKey),
    })),
    {
      value: 'none' as LastStatus | '',
      label: t('backoffice.pipelines.words.noRunYet'),
    },
  ]
}

export function emptyFilter(): DatasetFilter {
  return {
    q: '',
    standard: '',
    nature: '',
    flow: '',
    status: '',
    pausedOnly: false,
    withoutFlows: false,
    sort: 'id',
  }
}

export function isFiltered(filter: DatasetFilter) {
  return (
    Boolean(
      filter.q ||
      filter.standard ||
      filter.nature ||
      filter.flow ||
      filter.status,
    ) ||
    filter.pausedOnly ||
    filter.withoutFlows
  )
}

export interface DatasetRow {
  summary: DatasetSummary
  state: 'pending' | 'ready' | 'error'
  resolved?: DatasetFlows
  message?: string
}

// What a dataset the engine has not listed (yet) resolves to: nothing applies.
export function emptyResolution(summary: DatasetSummary): DatasetFlows {
  return {
    datasetId: summary.id,
    standard: summary.standard.name,
    nature: summary.nature,
    lifecycle: summary.lifecycle,
    flows: [],
  }
}

export function rowPaused(row: DatasetRow, pauses: Pause[]) {
  if (pauses.some((item) => item.key === 'global')) return true
  return (row.resolved?.flows ?? []).some((item) => item.pausedBy)
}

// The flows of a row once the flow filter is applied.
export function visibleFlows(row: DatasetRow, filter: DatasetFilter) {
  const flows = row.resolved?.flows ?? []
  return filter.flow ? flows.filter((item) => item.flow === filter.flow) : flows
}

export function nextRunOf(flows: EffectiveFlow[]) {
  const times = flows
    .filter((item) => item.nextRunAt && !item.error)
    .map((item) => Date.parse(item.nextRunAt!))
    .filter((value) => !Number.isNaN(value))
  return times.length ? Math.min(...times) : undefined
}

export function matchesQuery(summary: DatasetSummary, filter: DatasetFilter) {
  const needle = filter.q.trim().toLowerCase()
  if (!needle) return true
  return [summary.id, summary.collectionId, labelIn(summary.title, 'en')]
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

// Filters that read what the engine resolved leave out a row that is not resolved yet; the
// page says how many are still pending.
export function needsResolution(filter: DatasetFilter) {
  return Boolean(
    filter.flow ||
    filter.status ||
    filter.pausedOnly ||
    filter.withoutFlows ||
    filter.sort === 'next',
  )
}

function lastStatusOf(item: EffectiveFlow): LastStatus {
  return item.lastRun?.status ?? 'none'
}

export function matchesRow(
  row: DatasetRow,
  filter: DatasetFilter,
  pauses: Pause[],
) {
  if (!matchesQuery(row.summary, filter)) return false
  if (filter.standard && row.summary.standard.name !== filter.standard)
    return false
  if (filter.nature && row.summary.nature !== filter.nature) return false
  if (!needsResolution(filter)) return true
  if (row.state === 'pending') return false
  if (row.state === 'error')
    return (
      !filter.flow &&
      !filter.status &&
      !filter.withoutFlows &&
      (!filter.pausedOnly || rowPaused(row, pauses))
    )
  const flows = row.resolved?.flows ?? []
  if (filter.withoutFlows && flows.length) return false
  if (filter.flow && !flows.some((item) => item.flow === filter.flow))
    return false
  if (
    filter.status &&
    !visibleFlows(row, filter).some(
      (item) => lastStatusOf(item) === filter.status,
    )
  )
    return false
  if (filter.pausedOnly && !rowPaused(row, pauses)) return false
  return true
}

export function sortRows(rows: DatasetRow[], filter: DatasetFilter) {
  const byId = (a: DatasetRow, b: DatasetRow) =>
    a.summary.id.localeCompare(b.summary.id)
  if (filter.sort !== 'next') return [...rows].sort(byId)
  return [...rows].sort((a, b) => {
    const left = nextRunOf(visibleFlows(a, filter))
    const right = nextRunOf(visibleFlows(b, filter))
    if (left === undefined && right === undefined) return byId(a, b)
    if (left === undefined) return 1
    if (right === undefined) return -1
    return left - right || byId(a, b)
  })
}

// The pauses that hold the flow here, in the order the engine lists them: the global one, then
// every paused binding that contributes to it.
export function heldBy(
  item: Pick<EffectiveFlow, 'pausedBy' | 'pausedBindingIds'>,
) {
  return [
    ...(item.pausedBy === 'global' ? ['global' as const] : []),
    ...(item.pausedBindingIds ?? []),
  ]
}

// Which binding decided the flow here: the most specific one in `bindingIds`, least specific first.
export function decidedBy(
  t: Translate,
  item: EffectiveFlow,
  bindings: Binding[],
) {
  const id =
    item.winningBindingId ?? item.bindingIds[item.bindingIds.length - 1]
  if (!id) return undefined
  const binding = bindings.find((entry) => entry.id === id)
  const scope =
    binding?.scope ??
    (id.startsWith('dataset.')
      ? 'dataset'
      : id.startsWith('collection.')
        ? 'collection'
        : id.startsWith('rule.')
          ? 'rule'
          : 'all')
  const label = binding ? matchText(t, binding) : idWords(t, id)
  return { id, scope, label }
}

export interface UpcomingRun {
  key: string
  flow: string
  bindingId: string
  applies: string
  at: string
  paused: boolean
}

// The next scheduled runs across the bindings that fire, soonest first. A binding stands for the
// targets whose schedule it decides; a paused one still fires, and queues nothing.
export function upcomingRuns(
  t: Translate,
  bindings: Binding[],
  flows: Flow[],
  count: number,
) {
  return bindings
    .filter(
      (binding) =>
        binding.enabled &&
        !binding.orphan &&
        binding.schedule &&
        binding.nextRunAt,
    )
    .sort((a, b) => Date.parse(a.nextRunAt!) - Date.parse(b.nextRunAt!))
    .slice(0, count)
    .map((binding): UpcomingRun => ({
      key: binding.id,
      flow: binding.flow,
      bindingId: binding.id,
      applies: appliesTo(t, binding, flows),
      at: binding.nextRunAt!,
      paused: Boolean(binding.paused),
    }))
}

// How many listed datasets the bindings of a dataset flow reach: the most specific
// binding that fits (own, then collection, then rule) decides, and a disabled one switches the flow off for the dataset.
// The Datasets tab asks the engine for the authoritative answer; this count only labels the link.
export function datasetCount(
  flow: string,
  bindings: Binding[],
  catalog: DatasetSummary[],
) {
  const own = bindings.filter(
    (binding) =>
      binding.flow === flow && !binding.orphan && binding.scope !== 'all',
  )
  return catalog.filter((summary) => {
    if (summary.lifecycle === 'retired') return false
    const fitting = own
      .filter((binding) => {
        if (binding.scope === 'dataset') return binding.datasetId === summary.id
        if (
          binding.scope === 'collection' &&
          binding.collectionId !== summary.collectionId
        )
          return false
        return (
          (!binding.match?.standard ||
            binding.match.standard === summary.standard.name) &&
          (!binding.match?.nature || binding.match.nature === summary.nature)
        )
      })
      .sort((a, b) => bindingRank(a) - bindingRank(b))
    return fitting[fitting.length - 1]?.enabled === true
  }).length
}
