import type { Binding, Flow } from '../../../composables/engine-types.ts'
import type { MessageKey } from '@opendatahub/i18n'
import {
  capitalised,
  collectionScope,
  intervalText,
  lowercased,
  ruleWords,
  type Translate,
} from '../bindings/binding-text.ts'

function key(name: string) {
  return `backoffice.pipelines.flows.trigger.${name}` as MessageKey
}

export interface TriggerSummary {
  lines: string[]
  // The earliest run a binding of the flow will queue; a paused binding queues none.
  nextAt?: string
}

const maxLines = 3

function subject(t: Translate, binding: Binding, target: Flow['target']) {
  if (binding.scope === 'dataset')
    return t(key('forTarget'), {
      target: binding.datasetId ?? t(key('oneDataset')),
    })
  if (binding.scope === 'collection')
    return t(key('forTarget'), {
      target: collectionScope(
        t,
        binding.collectionId ?? t(key('oneCollection')),
        binding.match,
      ),
    })
  if (target === 'catalog') return t(key('forCatalog'))
  if (target === 'collection') return t(key('forEveryCollection'))
  return t(key('forTarget'), {
    target: lowercased(ruleWords(t, binding.match)),
  })
}

function ruleLine(t: Translate, binding: Binding, target: Flow['target']) {
  const schedule = binding.schedule
  if (!schedule) return ''
  return capitalised(
    t(key('line'), {
      interval: intervalText(t, schedule.everySeconds),
      subject: subject(t, binding, target),
    }),
  )
}

// Bindings of single collections or datasets: one line each when there is one, else a count.
function foldedLines(
  t: Translate,
  own: Binding[],
  scope: 'collection' | 'dataset',
  target: Flow['target'],
) {
  const found = own.filter(
    (binding) => binding.scope === scope && binding.schedule,
  )
  if (found.length === 1) return [ruleLine(t, found[0]!, target)]
  if (found.length > 1) return [t(key(`own.${scope}`), { count: found.length })]
  return []
}

function afterRunLine(t: Translate, flows: string[]) {
  if (!flows.length) return ''
  if (flows.length === 1) return t(key('afterOne'), { flow: flows[0] })
  return t(key('afterMany'), {
    flows: flows.slice(0, -1).join(', '),
    last: flows[flows.length - 1],
  })
}

// What starts a flow, in plain words, from its enabled bindings and its `on.afterRun` trigger.
// Bindings for single collections and datasets are folded into one line each so a long list
// stays readable.
export function triggerSummary(
  t: Translate,
  flow: Pick<Flow, 'name' | 'target'>,
  bindings: Binding[],
  afterRun: string[],
): TriggerSummary {
  const own = bindings.filter(
    (binding) =>
      binding.flow === flow.name && binding.enabled && !binding.orphan,
  )
  const rules = own.filter(
    (binding) => binding.scope !== 'dataset' && binding.scope !== 'collection',
  )
  const lines = rules
    .map((binding) => ruleLine(t, binding, flow.target))
    .filter(Boolean)
  lines.push(
    ...foldedLines(t, own, 'collection', flow.target),
    ...foldedLines(t, own, 'dataset', flow.target),
  )
  const after = afterRunLine(t, afterRun)
  if (after) lines.push(after)
  const upcoming = own
    .filter((binding) => binding.schedule && !binding.paused)
    .map((binding) => binding.nextRunAt)
    .filter((at): at is string => Boolean(at))
    .sort()[0]
  return {
    lines: lines.length ? lines : [t(key('manual'))],
    ...(upcoming ? { nextAt: upcoming } : {}),
  }
}

export function visibleLines(summary: TriggerSummary) {
  if (summary.lines.length <= maxLines)
    return { shown: summary.lines, hidden: 0 }
  return {
    shown: summary.lines.slice(0, maxLines - 1),
    hidden: summary.lines.length - (maxLines - 1),
  }
}
