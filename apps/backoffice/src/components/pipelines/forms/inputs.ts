import {
  exactRef,
  refPath,
  type FlowDoc,
  type ValueType,
} from '../../../flowdoc/index.ts'
import type { StepType } from '../../../composables/engine-types.ts'
import { humanName } from '../words.ts'
import type { LiteralType } from './literals.ts'
import { stepRecord } from './references.ts'

export type InputMode = 'ref' | 'literal'

export interface InputRow {
  name: string
  // What people call it.
  label: string
  // One line saying what to put in it.
  help: string
  // A sample value, shown as the placeholder.
  example: string
  // `any` for an input the step type does not declare, such as a script's.
  type: LiteralType
  expected: ValueType | undefined
  required: boolean | null
  // Rarely needed, so editors fold it.
  optional: boolean
  // What the input takes when nothing is set, as a reference such as `${distribution.accessURL}`.
  default: string
  description: string
  declared: boolean
}

export function stepTypeOf(
  stepTypes: StepType[],
  uses: unknown,
): StepType | undefined {
  return stepTypes.find((candidate) => candidate.uses === uses)
}

function withValues(flow: FlowDoc, stepId: string): Record<string, unknown> {
  const value = stepRecord(flow, stepId)?.with
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export function inputValue(
  flow: FlowDoc,
  stepId: string,
  name: string,
): unknown {
  return withValues(flow, stepId)[name]
}

// The declared ports first, then whatever else the file sets, then inputs the author just added.
export function inputRows(
  flow: FlowDoc,
  stepId: string,
  stepTypes: StepType[],
  added: string[] = [],
): InputRow[] {
  const step = stepRecord(flow, stepId)
  const type =
    step?.kind === 'script' ? undefined : stepTypeOf(stepTypes, step?.uses)
  const rows: InputRow[] = []
  const seen = new Set<string>()
  for (const [name, port] of Object.entries(type?.inputs ?? {})) {
    seen.add(name)
    rows.push({
      name,
      label: port.label ?? humanName(name),
      help: port.help ?? '',
      example: port.example ?? '',
      type: port.type,
      expected: port.type,
      required: port.required,
      optional: port.optional === true,
      default: port.default ?? '',
      description: port.description ?? '',
      declared: true,
    })
  }
  for (const name of [...Object.keys(withValues(flow, stepId)), ...added]) {
    if (seen.has(name)) {
      continue
    }
    seen.add(name)
    rows.push({
      name,
      label: name,
      help: '',
      example: '',
      type: 'any',
      expected: undefined,
      required: null,
      optional: false,
      default: '',
      description: '',
      declared: false,
    })
  }
  return rows
}

export function referenceOf(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }
  const ref = exactRef(value)
  return ref ? refPath(ref) : ''
}

// An input that holds a reference is edited as one; a value of any other kind as a literal.
export function modeOf(value: unknown): InputMode | null {
  if (value === undefined) {
    return null
  }
  return referenceOf(value) === '' ? 'literal' : 'ref'
}
