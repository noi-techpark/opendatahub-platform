import { computed, onScopeDispose, ref, type Ref } from 'vue'
import type { FlowRun } from './engine-types.ts'
import { useFlowRun, useLiveRun } from './use-engine.ts'

// One run followed on a page: its detail, the live logs and progress, and a clock for the
// elapsed times of what still runs.
export function useRunView(runId: Ref<string>) {
  const detail = useFlowRun(runId)
  const stream = useLiveRun(runId)
  const now = ref(Date.now())
  const timer = setInterval(() => (now.value = Date.now()), 1000)
  onScopeDispose(() => clearInterval(timer))
  const run = computed<FlowRun | undefined>(() =>
    runId.value ? detail.data.value?.run : undefined,
  )
  return {
    detail,
    stream,
    now,
    run,
    stepRuns: computed(() => detail.data.value?.stepRuns ?? []),
    statuses: computed(() => run.value?.steps ?? []),
  }
}
