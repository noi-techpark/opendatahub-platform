import type { StepProgress } from './engine-types.ts'

// Progress is kept per step, and per entry of a forEach step.
export function progressKey(stepId: string, item?: number) {
  return item === undefined ? stepId : `${stepId}#${item}`
}

export function stepProgress(
  progress: Record<string, StepProgress>,
  stepId: string,
  item?: number,
) {
  return progress[progressKey(stepId, item)]
}
