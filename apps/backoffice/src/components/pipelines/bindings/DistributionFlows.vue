<script setup lang="ts">
import { errorText } from '../../../api/error-text.ts'
import { Alert, Button, EmptyState, SectionHeading } from '@odh/design-system'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoles } from '../../../composables/use-roles.ts'
import { defaultFilter } from '../../../composables/engine-filters.ts'
import { runsQuery } from '../../../views/pipelines/runs.url.ts'
import {
  useBindings,
  useDistributionFlows,
  useFlowRuns,
  useFlows,
  useSaveBinding,
} from '../../../composables/use-engine.ts'
import QueryState from '../../QueryState.vue'
import SelectField from '../../form/SelectField.vue'
import EffectiveFlowCard from './EffectiveFlowCard.vue'
import RecentRuns from './RecentRuns.vue'
import { bindingInputOf } from './bindings.ts'

const { can } = useRoles()
const { t } = useMessages()

function key(name: string) {
  return `backoffice.pipelines.distributionFlows.${name}` as MessageKey
}

const props = defineProps<{ distributionId: string }>()

const canAuthor = computed(() => can('pipeline-author'))

const resolved = useDistributionFlows(() => props.distributionId)
const overrides = useBindings(() => ({
  distributionId: props.distributionId,
  scope: 'distribution' as const,
}))
const flows = useFlows()
const recent = useFlowRuns(() => ({
  ...defaultFilter(),
  distributionId: props.distributionId,
  status: [],
  hideDismissed: false,
}))
const save = useSaveBinding()

const message = ref('')
const failure = ref('')
const added = ref('')

const overrideOf = (flow: string) =>
  (overrides.data.value ?? []).find((item) => item.flow === flow)
const disabled = computed(() =>
  (overrides.data.value ?? []).filter((item) => !item.enabled && !item.orphan),
)
const addable = computed(() => {
  const taken = new Set([
    ...(resolved.data.value?.flows ?? []).map((item) => item.flow),
    ...disabled.value.map((item) => item.flow),
  ])
  return [
    { value: '', label: t(key('chooseFlow')) },
    ...(flows.data.value ?? [])
      .filter((item) => item.target === 'distribution' && !taken.has(item.name))
      .map((item) => ({ value: item.name, label: item.name })),
  ]
})
const runs = computed(
  () =>
    recent.data.value?.pages.flatMap((page) => page.items).slice(0, 5) ?? [],
)
const allRuns = computed(() => ({
  path: '/catalog/pipelines/runs',
  query: runsQuery({
    ...defaultFilter(),
    distributionId: props.distributionId,
    status: [],
    hideDismissed: false,
  }),
}))

function done(text: string) {
  message.value = text
  failure.value = ''
}

function fail(error: unknown) {
  failure.value = errorText(error, t)
  message.value = ''
}

async function enable(flow: string) {
  const existing = overrideOf(flow)
  if (!existing) return
  try {
    await save.mutateAsync({
      existing,
      binding: bindingInputOf(existing, { enabled: true }),
    })
    done(t(key('enabled'), { flow }))
  } catch (error) {
    fail(error)
  }
}

async function addFlow() {
  if (!added.value) return
  const flow = added.value
  try {
    await save.mutateAsync({
      binding: {
        scope: 'distribution',
        flow,
        distributionId: props.distributionId,
        params: {},
        schedule: { everySeconds: 86_400 },
        enabled: true,
      },
    })
    added.value = ''
    done(t(key('added'), { flow }))
  } catch (error) {
    fail(error)
  }
}
</script>

<template>
  <section
    id="engine-flows"
    aria-labelledby="engine-flows-heading"
    class="flex scroll-mt-24 flex-col gap-4"
  >
    <div>
      <SectionHeading
        :title="t(key('title'))"
        heading-id="engine-flows-heading"
      />
      <p class="text-body-sm text-ink-muted mt-1">
        {{ t(key('description')) }}
        <RouterLink to="/catalog/pipelines/flows" class="underline">
          {{ t(key('all')) }}
        </RouterLink>
      </p>
    </div>

    <Alert v-if="message || failure" :tone="failure ? 'danger' : 'success'">
      {{ failure || message }}
    </Alert>

    <QueryState
      :loading="resolved.isPending.value"
      :error="resolved.error.value"
      @retry="resolved.refetch()"
    >
      <template v-if="resolved.data.value">
        <p class="text-body-sm text-ink-muted">
          {{ t(key('resolvedFor')) }}
          <span class="font-mono">{{ resolved.data.value.standard }}</span>,
          {{ resolved.data.value.nature }}, {{ resolved.data.value.lifecycle }}.
        </p>
        <EmptyState v-if="!resolved.data.value.flows.length">
          {{
            t(
              key(
                resolved.data.value.lifecycle === 'retired'
                  ? 'retired'
                  : 'noFlow',
              ),
            )
          }}
        </EmptyState>
        <EffectiveFlowCard
          v-for="item in resolved.data.value.flows"
          :key="item.flow"
          :distribution-id="distributionId"
          :effective="item"
          :override="overrideOf(item.flow)"
          :overrides-loaded="overrides.isSuccess.value"
        />
      </template>
    </QueryState>

    <section
      v-if="disabled.length"
      aria-labelledby="engine-disabled-heading"
      class="flex flex-col gap-2"
    >
      <h3 id="engine-disabled-heading" class="font-bold">
        {{ t(key('disabledTitle')) }}
      </h3>
      <ul class="flex flex-col gap-2">
        <li
          v-for="item in disabled"
          :key="item.id"
          class="border-line rounded-control flex flex-wrap items-center justify-between gap-2 border px-3 py-2"
        >
          <span class="font-mono">{{ item.flow }}</span>
          <Button
            v-if="canAuthor"
            size="xs"
            :aria-label="t(key('enableOf'), { flow: item.flow })"
            :disabled="save.isPending.value"
            @click="enable(item.flow)"
          >
            {{ t(key('enable')) }}
          </Button>
        </li>
      </ul>
    </section>

    <div v-if="canAuthor" class="flex flex-wrap items-end gap-3">
      <div class="min-w-48">
        <SelectField
          v-model="added"
          :label="t(key('addLabel'))"
          :options="addable"
          :hint="t(key('addHint'))"
        />
      </div>
      <Button
        size="sm"
        :disabled="!added || save.isPending.value"
        @click="addFlow"
      >
        {{ t(key('add')) }}
      </Button>
    </div>

    <h3 class="font-bold">{{ t(key('recent')) }}</h3>
    <QueryState
      :loading="recent.isPending.value"
      :error="recent.error.value"
      @retry="recent.refetch()"
    >
      <EmptyState v-if="!runs.length">{{ t(key('noRuns')) }}</EmptyState>
      <RecentRuns v-else :runs="runs" />
    </QueryState>
    <RouterLink :to="allRuns" class="text-body-sm font-bold underline">
      {{ t(key('allRuns')) }}
    </RouterLink>
  </section>
</template>
