<script setup lang="ts">
import {
  Alert,
  Button,
  ChoiceChip,
  EmptyState,
  SearchBar,
} from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRoles } from '../../composables/use-roles.ts'
import { useBindings, useFlows } from '../../composables/use-engine.ts'
import { useAllDistributions } from '../../composables/use-engine-distributions.ts'
import { distributionCount } from '../../components/pipelines/distributions/distributions.ts'
import ListPage from '../../components/ListPage.vue'
import PauseBanner from '../../components/pipelines/PauseBanner.vue'
import FlowListItem from '../../components/pipelines/flows/FlowListItem.vue'
import AllPipelinesSwitch from '../../components/pipelines/pause/AllPipelinesSwitch.vue'
import QueryState from '../../components/QueryState.vue'

const { can } = useRoles()
const { t } = useMessages()

const route = useRoute()
const router = useRouter()
const canAuthor = computed(() => can('pipeline-author'))
const flows = useFlows()
const bindings = useBindings({})
const catalog = useAllDistributions(() => ({ standard: '', nature: '' }))
const message = ref('')

const search = computed(() =>
  typeof route.query.q === 'string' ? route.query.q : '',
)
const pausedOnly = computed(() => route.query.paused === '1')
const inactiveOnly = computed(() => route.query.inactive === '1')

const items = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return (flows.data.value ?? [])
    .filter((flow) => !pausedOnly.value || flow.paused)
    .filter((flow) => !inactiveOnly.value || flow.activeRevision === undefined)
    .filter(
      (flow) =>
        !needle ||
        flow.name.toLowerCase().includes(needle) ||
        (flow.description ?? '').toLowerCase().includes(needle),
    )
})
const pausedCount = computed(
  () => (flows.data.value ?? []).filter((flow) => flow.paused).length,
)
const inactiveCount = computed(
  () =>
    (flows.data.value ?? []).filter((flow) => flow.activeRevision === undefined)
      .length,
)

function setQuery(change: Record<string, string>) {
  const next = { ...route.query, ...change }
  for (const key of Object.keys(next)) if (!next[key]) delete next[key]
  void router.replace({ query: next })
}
</script>

<template>
  <ListPage
    :title="t('backoffice.pipelines.titles.flows')"
    :description="t('backoffice.pipelines.flows.description')"
  >
    <template #actions>
      <AllPipelinesSwitch />
      <Button
        v-if="canAuthor"
        variant="primary"
        href="/catalog/pipelines/flows/new"
      >
        {{ t('backoffice.pipelines.flows.new') }}
      </Button>
    </template>
    <PauseBanner manage />
    <div
      class="flex flex-col gap-3"
      role="search"
      :aria-label="t('backoffice.pipelines.flows.filter')"
    >
      <SearchBar
        :query="search"
        :placeholder="t('backoffice.pipelines.flows.searchPlaceholder')"
        :input-label="t('backoffice.pipelines.flows.search')"
        :submit-label="t('backoffice.list.search')"
        @update:query="setQuery({ q: $event })"
      />
      <div class="flex flex-wrap gap-2">
        <ChoiceChip
          :selected="pausedOnly"
          @update:selected="setQuery({ paused: $event ? '1' : '' })"
        >
          {{
            t('backoffice.pipelines.flows.pausedOnly', { count: pausedCount })
          }}
        </ChoiceChip>
        <ChoiceChip
          :selected="inactiveOnly"
          @update:selected="setQuery({ inactive: $event ? '1' : '' })"
        >
          {{
            t('backoffice.pipelines.flows.inactiveOnly', {
              count: inactiveCount,
            })
          }}
        </ChoiceChip>
      </div>
    </div>
    <Alert v-if="message" tone="success">{{ message }}</Alert>
    <QueryState
      :loading="flows.isPending.value"
      :error="flows.error.value"
      @retry="flows.refetch()"
    >
      <EmptyState v-if="!items.length">
        {{
          flows.data.value?.length
            ? t('backoffice.pipelines.flows.noMatch')
            : t('backoffice.pipelines.flows.none')
        }}
      </EmptyState>
      <ul
        v-else
        class="flex flex-col gap-4"
        :aria-label="t('backoffice.pipelines.titles.flows')"
      >
        <li v-for="flow in items" :key="flow.name">
          <FlowListItem
            :flow="flow"
            :bindings="bindings.data.value ?? []"
            :distributions="
              distributionCount(
                flow.name,
                bindings.data.value ?? [],
                catalog.data.value ?? [],
              )
            "
            @started="message = $event"
          />
        </li>
      </ul>
    </QueryState>
  </ListPage>
</template>
