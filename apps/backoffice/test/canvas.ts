import { loadFlow, type FlowDoc } from '../src/flowdoc/index.ts'
import { bundleFlows } from './flows/vectors.ts'
import { mockStepTypes } from './mocks/step-types.ts'
import type { StepType } from '../src/components/pipelines/canvas/types.ts'

export function contentFlow(): FlowDoc {
  const vector = bundleFlows.find((item) => item.name === 'content')
  if (!vector) {
    throw new Error('engine/flows/content.yaml is missing')
  }
  return loadFlow(vector.text)
}

export const stepTypes: StepType[] = mockStepTypes
