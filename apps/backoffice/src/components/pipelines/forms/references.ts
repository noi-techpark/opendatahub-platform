import {
  RUN_OUTCOMES,
  type FlowDoc,
  type ValueType,
} from '../../../flowdoc/index.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import type { MessageKey } from '@opendatahub/i18n'
import type { Translate } from './messages.ts'

export type RefGroup =
  'item' | 'upstream' | 'other' | 'distribution' | 'dataset' | 'params' | 'run'

const GROUP_LABELS = {
  item: 'backoffice.pipelines.forms.refGroup.item',
  upstream: 'backoffice.pipelines.forms.refGroup.upstream',
  other: 'backoffice.pipelines.forms.refGroup.other',
  distribution: 'backoffice.pipelines.forms.refGroup.distribution',
  dataset: 'backoffice.pipelines.forms.refGroup.dataset',
  params: 'backoffice.pipelines.forms.refGroup.params',
  run: 'backoffice.pipelines.forms.refGroup.run',
} as const satisfies Record<RefGroup, MessageKey>

const GROUP_ORDER: RefGroup[] = [
  'item',
  'upstream',
  'other',
  'params',
  'distribution',
  'dataset',
  'run',
]

export interface RefCandidate {
  // The reference without `${}`, as `setInput` takes it.
  path: string
  label: string
  // `any` is a value whose type is not declared, such as a param without a type.
  type: ValueType | 'any'
  group: RefGroup
  // Values a comparison on this field can only take.
  choices?: unknown[]
}

const DISTRIBUTION_FIELDS: [string, unknown[]?][] = [
  ['id'],
  ['accessURL'],
  [
    'standard',
    [
      'opendatahub-content',
      'opendatahub-timeseries',
      'gtfs',
      'gtfs-rt',
      'siri',
      'netex',
      'gbfs',
    ],
  ],
  ['entity'],
  ['nature', ['static', 'realtime', 'archive']],
  ['lifecycle', ['beta', 'supported', 'deprecated', 'retired']],
  ['mediaType'],
]

const RUN_FIELDS: [string, ValueType, unknown[]?][] = [
  ['id', 'string'],
  ['force', 'boolean'],
  ['mode', 'string', ['normal', 'dry-run']],
  ['trigger', 'string', ['schedule', 'after-run', 'manual', 'test', 'retry']],
]

type Loose = Record<string, unknown>

function isObject(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function stepRecord(flow: FlowDoc, id: string): Loose | null {
  const steps = flow.definition?.steps
  if (!Array.isArray(steps)) {
    return null
  }
  const found = steps.find((step) => isObject(step) && step.id === id)
  return isObject(found) ? found : null
}

// What a source of this type can feed into an input of the expected type.
export function typeAccepts(
  expected: ValueType | undefined,
  actual: ValueType | 'any',
): boolean {
  if (expected === undefined || actual === 'any' || expected === actual) {
    return true
  }
  return expected === 'number' && actual === 'integer'
}

interface Port {
  type: ValueType
}

function outputsOf(step: Loose, stepTypes: StepType[]): Record<string, Port> {
  if (step.kind === 'script') {
    return isObject(step.outputs) ? (step.outputs as Record<string, Port>) : {}
  }
  const type = stepTypes.find((candidate) => candidate.uses === step.uses)
  return type?.outputs ?? {}
}

function stepCandidates(
  flow: FlowDoc,
  stepId: string,
  stepTypes: StepType[],
  includeSelf: boolean,
): RefCandidate[] {
  const blocked = new Set(flow.graph.descendants(stepId))
  const ancestors = new Set(flow.graph.ancestors(stepId))
  const reader = flow.graph.isFinally(stepId)
  const result: RefCandidate[] = []
  for (const id of flow.graph.steps) {
    const own = id === stepId
    if ((own && !includeSelf) || (!own && blocked.has(id))) {
      continue
    }
    if (!reader && flow.graph.isFinally(id)) {
      continue
    }
    const step = stepRecord(flow, id)
    if (!step) {
      continue
    }
    for (const [name, port] of Object.entries(outputsOf(step, stepTypes))) {
      result.push({
        path: `steps.${id}.outputs.${name}`,
        label: `${id} → ${name}`,
        type: port.type,
        group: ancestors.has(id) || own ? 'upstream' : 'other',
      })
    }
  }
  return result
}

export interface CandidateOptions {
  // Steps' own outputs are valid in `stopIf`, which runs after the step.
  includeSelf?: boolean
  // `run.outcome` exists in the `when` of a finally step only.
  includeOutcome?: boolean
  // The entry of a forEach step is read in `with` and `when`, not in `stopIf`.
  withoutItem?: boolean
}

// Every value the step can read: outputs of the steps it can wait for (its ancestors and any
// step that can be connected without closing a loop), params, the target and the run.
export function referenceCandidates(
  flow: FlowDoc,
  stepId: string,
  stepTypes: StepType[],
  options: CandidateOptions = {},
): RefCandidate[] {
  const result = stepCandidates(
    flow,
    stepId,
    stepTypes,
    options.includeSelf === true,
  )
  const entry = stepRecord(flow, stepId)?.forEach
  const name = isObject(entry) ? entry.as : undefined
  if (typeof name === 'string' && name !== '' && !options.withoutItem) {
    result.unshift({
      path: name,
      label: name,
      type: 'any',
      group: 'item',
    })
  }
  const params = flow.definition?.params
  if (isObject(params)) {
    for (const [name, spec] of Object.entries(params)) {
      const type = isObject(spec)
        ? (spec.type as ValueType | undefined)
        : undefined
      const choices =
        isObject(spec) && Array.isArray(spec.enum) ? spec.enum : undefined
      result.push({
        path: `params.${name}`,
        label: name,
        type: type ?? 'any',
        group: 'params',
        choices,
      })
    }
  }
  const target = flow.definition?.target
  if (target === 'distribution') {
    for (const [name, choices] of DISTRIBUTION_FIELDS) {
      result.push({
        path: `distribution.${name}`,
        label: name,
        type: 'string',
        group: 'distribution',
        choices,
      })
    }
  }
  if (target === 'distribution' || target === 'dataset') {
    result.push({
      path: 'dataset.id',
      label: 'id',
      type: 'string',
      group: 'dataset',
    })
  }
  for (const [name, type, choices] of RUN_FIELDS) {
    result.push({
      path: `run.${name}`,
      label: name,
      type,
      group: 'run',
      choices,
    })
  }
  if (options.includeOutcome) {
    result.push({
      path: 'run.outcome',
      label: 'outcome',
      type: 'string',
      group: 'run',
      choices: [...RUN_OUTCOMES],
    })
  }
  return result
}

export function acceptedBy(
  candidates: RefCandidate[],
  expected: ValueType | undefined,
): RefCandidate[] {
  return candidates.filter((candidate) => typeAccepts(expected, candidate.type))
}

// The item of a forEach step is said to be the item; every other value goes by its name.
export function candidateLabel(candidate: RefCandidate, t: Translate): string {
  return candidate.group === 'item'
    ? t('backoffice.pipelines.forms.itemOf', { name: candidate.label })
    : candidate.label
}

export interface CandidateGroup {
  group: RefGroup
  label: string
  items: RefCandidate[]
}

export function groupCandidates(
  candidates: RefCandidate[],
  t: Translate,
): CandidateGroup[] {
  return GROUP_ORDER.flatMap((group) => {
    const items = candidates.filter((candidate) => candidate.group === group)
    return items.length > 0
      ? [{ group, label: t(GROUP_LABELS[group]), items }]
      : []
  })
}
