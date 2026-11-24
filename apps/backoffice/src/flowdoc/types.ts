import type { components } from '../api/orchestrator.ts'

type Schemas = components['schemas']

export type Condition = Schemas['Condition']
export type RetryPolicy = Schemas['RetryPolicy']
export type StepResources = Schemas['StepResources']
export type StepKind = Schemas['StepKind']
export type ValueType = Schemas['ValueType']
export type FlowTarget = Schemas['FlowTarget']
export type StepOutputSpec = Schemas['StepOutputSpec']

// The defaults of maxParallel and maxItems are the engine's, so a flow leaves them out.
export type ForEach = Pick<Schemas['ForEach'], 'items' | 'as'> &
  Partial<Pick<Schemas['ForEach'], 'maxParallel' | 'maxItems'>>

export type ParamSpec = Schemas['ParamSpec']

export type FlowConcurrency = Partial<Schemas['FlowConcurrency']>

// A step as written in the file; the defaults the engine fills in stay out of it.
export interface NewStep {
  id: string
  kind: StepKind
  uses: string
  finally?: boolean
  name?: string
  with?: Record<string, unknown>
  after?: string[]
  forEach?: ForEach
  when?: Condition[]
  stopIf?: Condition[]
  outputs?: Record<string, StepOutputSpec>
  retry?: RetryPolicy
  timeoutSeconds?: number
  resources?: StepResources
}

// What an input holds: a reference path such as `steps.fetch.outputs.records`, or a literal.
export type InputValue = { ref: string } | { literal: unknown }

export type ConditionList = 'when' | 'stopIf'
