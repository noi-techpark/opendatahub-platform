import { toValue, type MaybeRefOrGetter } from 'vue'
import type { SelectOption } from 'opendatahub-vue-design'
import { useQuery } from '@tanstack/vue-query'
import { catalog } from '../../../api/client.ts'
import { result, retryRead } from '../../../api/result.ts'
import { engine } from '../../../composables/use-engine.ts'

export interface TestTarget {
  id: string
  title: string
  // Why the target is offered: a binding for it alone, or a rule that matches it.
  because: 'override' | 'collection' | 'rule'
}

const live = ['beta', 'supported', 'deprecated'] as const
const perRule = 50

// The datasets a flow is bound to: the overrides name them, and each enabled rule, and each
// enabled binding of one collection, is asked of the catalog by its standard and nature. Which bindings win for a dataset is left to
// the engine (`listDatasetFlows`), not worked out here.
export function useTestTargets(
  flow: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    queryKey: ['engine', 'test-targets', flow] as const,
    queryFn: async ({ signal }): Promise<TestTarget[]> => {
      const bindings = result(
        await engine.GET('/orchestrator/bindings', {
          params: { query: { flow: toValue(flow) } },
          signal,
        }),
      ).filter((binding) => binding.enabled && !binding.orphan)
      const found = new Map<string, TestTarget>()
      for (const binding of bindings)
        if (binding.scope === 'dataset' && binding.datasetId)
          found.set(binding.datasetId, {
            id: binding.datasetId,
            title: binding.datasetId,
            because: 'override',
          })
      const rules = bindings.filter(
        (binding) => binding.scope === 'rule' || binding.scope === 'collection',
      )
      const lists = await Promise.all(
        rules.map(async (rule) => ({
          because:
            rule.scope === 'collection'
              ? ('collection' as const)
              : ('rule' as const),
          page: result(
            await catalog.GET('/v1/datasets', {
              params: {
                query: {
                  ...(rule.collectionId
                    ? { collectionId: rule.collectionId }
                    : {}),
                  ...(rule.match?.standard
                    ? { standard: [rule.match.standard] }
                    : {}),
                  ...(rule.match?.nature
                    ? { nature: [rule.match.nature] }
                    : {}),
                  lifecycle: [...live],
                  pagesize: perRule,
                },
              },
              signal,
            }),
          ),
        })),
      )
      for (const { because, page } of lists)
        for (const item of page.items)
          if (!found.has(item.id))
            found.set(item.id, {
              id: item.id,
              title: item.title.en ?? item.id,
              because,
            })
      return [...found.values()].sort((a, b) => a.id.localeCompare(b.id))
    },
    enabled: () => toValue(enabled),
    retry: retryRead,
    staleTime: 60_000,
  })
}

/** Records as a picker lists them: by id, which is what is typed, with the title, which the search also reads. */
export function targetOptions(
  records: readonly Pick<TestTarget, 'id' | 'title'>[],
): SelectOption[] {
  return records.map(({ id, title }) => ({
    value: id,
    label: id,
    ...(title && title !== id ? { description: title } : {}),
  }))
}
