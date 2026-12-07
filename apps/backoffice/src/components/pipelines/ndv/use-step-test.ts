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

  const needsDataset = computed(() => toValue(options.target) === 'dataset')
  const suggestions = useTestTargets(
    () => toValue(options.flow),
    () => needsDataset.value && !toValue(options.run)?.datasetId,
  )
  const datasetId = computed(
    () =>
      toValue(options.run)?.datasetId ??
      (typed.value.trim() || (suggestions.data.value?.[0]?.id ?? '')),
  )
  const collectionId = computed(() => toValue(options.run)?.collectionId ?? '')
  const ready = computed(() => {
    const target = toValue(options.target)
    if (target === 'dataset') return datasetId.value !== ''
    if (target === 'collection') return collectionId.value !== ''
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
            ...(needsDataset.value ? { datasetId: datasetId.value } : {}),
            ...(toValue(options.target) === 'collection'
              ? { collectionId: collectionId.value }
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
    needsDataset,
    datasetId,
    suggestions: computed(() => suggestions.data.value ?? []),
    pending: computed(() => start.isPending.value),
  }
}
