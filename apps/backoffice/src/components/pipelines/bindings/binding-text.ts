import type { MessageKey } from '@opendatahub/i18n'
import type { TagTone } from 'opendatahub-vue-design'
import type {
  Binding,
  BindingSchedule,
  RevisionSummary,
} from '../../../composables/engine-types.ts'
import { natureKeys, standardKeys } from '../../../catalog/labels.ts'
import type { Nature, StandardName } from '../../../api/types.ts'

export type Translate = (
  key: MessageKey,
  values?: Record<string, unknown>,
) => string

const words = 'backoffice.pipelines.words'

function key(name: string) {
  return `${words}.${name}` as MessageKey
}

function standardName(t: Translate, name: string) {
  return name in standardKeys ? t(standardKeys[name as StandardName]) : name
}

function natureName(t: Translate, name: string) {
  return name in natureKeys ? t(natureKeys[name as Nature]) : name
}

/** "GTFS, Static": which distributions a match covers; empty when it covers all of them. */
export function matchKinds(t: Translate, match: Binding['match']) {
  return [
    match?.standard ? standardName(t, match.standard) : '',
    match?.nature ? natureName(t, match.nature) : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/** What a rule applies to: "Every distribution (GTFS, Static)". */
export function ruleWords(t: Translate, match: Binding['match']) {
  const kinds = matchKinds(t, match)
  return kinds ? t(key('ruleKinds'), { kinds }) : t(key('ruleAll'))
}

/** "museums", or "museums · GTFS only" when only some of its distributions are covered. */
export function datasetScope(
  t: Translate,
  datasetId: string,
  match: Binding['match'],
) {
  const kinds = matchKinds(t, match)
  return kinds
    ? t(key('datasetKinds'), { dataset: datasetId, kinds })
    : datasetId
}

/** What a binding applies to, in words: "Every distribution (GTFS)", "<id> · own schedule". */
export function matchText(
  t: Translate,
  binding: Pick<Binding, 'scope' | 'match' | 'distributionId' | 'datasetId'>,
) {
  if (binding.scope === 'distribution')
    return t(key('ownSchedule'), { subject: binding.distributionId ?? '' })
  if (binding.scope === 'dataset')
    return t(key('ownSchedule'), {
      subject: datasetScope(t, binding.datasetId ?? '', binding.match),
    })
  if (binding.scope === 'all') return t(key('everyDatasetOrCatalog'))
  return ruleWords(t, binding.match)
}

function matchOfParts(
  standard: string | undefined,
  nature: string | undefined,
): Binding['match'] {
  return {
    ...(standard && standard !== 'any' ? { standard: standard as never } : {}),
    ...(nature && nature !== 'any' ? { nature: nature as never } : {}),
  }
}

/**
 * The words for a binding known by its id only: `rule.gtfs.gtfs.static`,
 * `dataset.content.museums.any.any`, `distribution.content.museums.pois`.
 */
export function idWords(t: Translate, id: string): string {
  const parts = id.split('.')
  if (parts[0] === 'rule') return ruleWords(t, matchOfParts(parts[2], parts[3]))
  if (parts[0] === 'dataset')
    return t(key('ownSchedule'), {
      subject: datasetScope(
        t,
        parts[2] ?? '',
        matchOfParts(parts[3], parts[4]),
      ),
    })
  if (parts[0] === 'distribution')
    return t(key('ownSchedule'), { subject: parts.slice(2).join('.') })
  return t(key('everyDatasetOrCatalog'))
}

/** Which settings decide a flow for a distribution, from the id of the winning binding. */
export function decidedByWords(t: Translate, id: string): string {
  if (id.startsWith('distribution.')) return t(key('decidedBy.distribution'))
  if (id.startsWith('dataset.')) return t(key('decidedBy.dataset'))
  return t(key('decidedBy.rule'))
}

/**
 * Who holds a flow, from the key of the pause: `global`, `flow:<name>` or `binding:<id>`, or from
 * the id of a paused binding.
 */
export function heldByWords(t: Translate, pausedBy: string): string {
  if (pausedBy === 'global') return t(key('pausedOn.global'))
  if (pausedBy.startsWith('flow:'))
    return t(key('pausedOn.flow'), { flow: pausedBy.slice(5) })
  return t(key('pausedOn.binding'), {
    target: idWords(t, pausedBy.replace(/^binding:/, '')),
  })
}

export const scopeKeys = {
  rule: key('scope.rule'),
  dataset: key('scope.dataset'),
  distribution: key('scope.distribution'),
  all: key('scope.all'),
} as const

export interface Tag {
  label: string
  tone: TagTone
}

export function bindingTags(t: Translate, binding: Binding): Tag[] {
  const tags: Tag[] = []
  if (!binding.enabled)
    tags.push({ label: t(key('badge.disabled')), tone: 'warning' })
  if (binding.orphan)
    tags.push({
      label: t(
        key(
          binding.scope === 'dataset'
            ? 'badge.datasetRemoved'
            : 'badge.distributionRemoved',
        ),
      ),
      tone: 'danger',
    })
  if (binding.pinnedRevision)
    tags.push({
      label: t(key('badge.pinned'), { revision: binding.pinnedRevision }),
      tone: 'dark',
    })
  for (const [script, revision] of Object.entries(binding.scriptPins ?? {}))
    tags.push({
      label: t(key('badge.scriptPinned'), { script, revision }),
      tone: 'dark',
    })
  return tags
}

const intervals = [
  { size: 86_400, one: 'every.oneDay', many: 'every.manyDays' },
  { size: 3_600, one: 'every.oneHour', many: 'every.manyHours' },
  { size: 60, one: 'every.oneMinute', many: 'every.manyMinutes' },
]

export function intervalText(t: Translate, seconds: number) {
  const found = intervals.find((item) => seconds % item.size === 0)
  if (!found) return t(key('every.seconds'), { count: seconds })
  const count = seconds / found.size
  return count === 1 ? t(key(found.one)) : t(key(found.many), { count })
}

export function scheduleText(t: Translate, schedule: BindingSchedule | null) {
  return schedule === null
    ? t(key('manualOnly'))
    : intervalText(t, schedule.everySeconds)
}

function revisionLabel(t: Translate, item: RevisionSummary) {
  return t(key(item.active ? 'pin.revisionActive' : 'pin.revision'), {
    revision: item.revision,
    message: item.message,
  })
}

/** The pinned revision stays selectable when it is older than the pages loaded so far. */
export function pinOptions(
  t: Translate,
  items: RevisionSummary[],
  pinned: string,
  activeRevision?: number,
) {
  const options = [
    {
      value: '',
      label:
        activeRevision === undefined
          ? t(key('pin.follow'))
          : t(key('pin.followNow'), { revision: activeRevision }),
    },
    ...items.map((item) => ({
      value: String(item.revision),
      label: revisionLabel(t, item),
    })),
  ]
  if (pinned && !options.some((option) => option.value === pinned))
    options.push({
      value: pinned,
      label: t(key('pin.pinned'), { revision: pinned }),
    })
  return options
}

export function capitalised(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function lowercased(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1)
}
