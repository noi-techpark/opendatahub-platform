import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import type { FlowDoc } from '../../../flowdoc/index.ts'
import { problemsOf } from '../../../composables/engine-problems.ts'
import type { FlowRun, FlowTarget } from '../../../composables/engine-types.ts'
import { useCreateTestRun } from '../../../composables/use-engine.ts'
import { useScriptDrafts } from '../../../composables/use-script-drafts.ts'
import { overrideOf, scriptsUsed, testRunRequest } from '../testrun/requests.ts'
import { useTestTargets } from '../testrun/use-test-targets.ts'

export interface StepTestOptions {
  flow: MaybeRefOrGetter<string>
  target: MaybeRefOrGetter<FlowTarget>
  doc: MaybeRefOrGetter<FlowDoc>
  // The run whose recorded outputs the upstream steps reuse.
  run: MaybeRefOrGetter<FlowRun | undefined>
}

// A dry run of the draft up to one step. The steps before it take the outputs the selected run
// recorded when they did not change, so only this step and what it needs run again.
export function useStepTest(options: StepTestOptions) {
  const start = useCreateTestRun()
  const drafts = useScriptDrafts()
  const failure = ref('')
  const typed = ref('')

  const needsDistribution = computed(
    () => toValue(options.target) === 'distribution',
  )
  const suggestions = useTestTargets(
    () => toValue(options.flow),
    () => needsDistribution.value && !toValue(options.run)?.distributionId,
  )
  const distributionId = computed(
    () =>
      toValue(options.run)?.distributionId ??
      (typed.value.trim() || (suggestions.data.value?.[0]?.id ?? '')),
  )
  const datasetId = computed(() => toValue(options.run)?.datasetId ?? '')
  const ready = computed(() => {
    const target = toValue(options.target)
    if (target === 'distribution') return distributionId.value !== ''
    if (target === 'dataset') return datasetId.value !== ''
    return true
  })

  async function test(stepId: string): Promise<FlowRun | undefined> {
    failure.value = ''
    const doc = toValue(options.doc)
    const source = toValue(options.run)
    const reusable =
      source !== undefined &&
      source.flow === toValue(options.flow) &&
      !source.outputsExpired
    const scripts: Record<
      string,
      NonNullable<ReturnType<typeof overrideOf>>
    > = {}
    for (const script of scriptsUsed(doc)) {
      const override = overrideOf(
        { kind: 'draft' },
        drafts.get(script.name)?.content,
      )
      if (override) scripts[script.name] = override
    }
    try {
      return await start.mutateAsync(
        testRunRequest({
          flow: toValue(options.flow),
          source: { draft: doc.text },
          target: {
            ...(needsDistribution.value
              ? { distributionId: distributionId.value }
              : {}),
            ...(toValue(options.target) === 'dataset'
              ? { datasetId: datasetId.value }
              : {}),
          },
          untilStep: stepId,
          ...(reusable ? { reuseFrom: source.id, rerunSteps: [stepId] } : {}),
          dryRun: true,
          ...(source?.params && reusable ? { params: source.params } : {}),
          scripts,
        }),
      )
    } catch (error) {
      const problems = problemsOf(error)
      failure.value = problems.length
        ? `${(error as Error).message}: ${problems.map((item) => item.message).join('; ')}`
        : (error as Error).message
      return undefined
    }
  }

  return {
    test,
    failure,
    typed,
    ready,
    needsDistribution,
    distributionId,
    suggestions: computed(() => suggestions.data.value ?? []),
    pending: computed(() => start.isPending.value),
  }
}
