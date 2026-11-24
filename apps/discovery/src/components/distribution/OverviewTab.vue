<script setup lang="ts">
import {
  FactList,
  InlineNotice,
  Panel,
  SmartLink,
  StatGrid,
  focusRing,
  type FactItem,
} from '@odh/design-system'
import {
  formatFactValue,
  labelIn,
  liveFeed,
  validBbox,
  type DataServiceSummary,
  type Distribution,
  type DistributionSummary,
  type Part,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import PartsTable from './PartsTable.vue'
import ProviderList from './ProviderList.vue'
import ReachabilityLine from './ReachabilityLine.vue'

const props = defineProps<{
  distribution: Distribution
  siblings: DistributionSummary[]
  service: DataServiceSummary | undefined
  parts: Part[]
  hasMoreParts: boolean
  loadingParts: boolean
}>()

defineEmits<{ moreParts: [] }>()

const { t } = useMessages()
const { lang, date, coverage, number } = useContentLanguage()
const labels = useLabels()

const enhancement = computed(() => props.distribution.enhancement)
const isArchive = computed(() => props.distribution.nature === 'archive')
const notLive = computed(
  () =>
    props.distribution.nature === 'realtime' && !liveFeed(props.distribution),
)

const endpoint = computed<FactItem[]>(() => [
  {
    label: t('discovery.distribution.endpoints.url'),
    value: props.distribution.accessURL,
    mono: true,
  },
  {
    label: t('discovery.distribution.endpoints.mediaType'),
    value: props.distribution.mediaType,
    mono: true,
  },
  ...(props.service
    ? [
        {
          label: t('discovery.distribution.endpoints.service'),
          value: labelIn(props.service.title, lang.value) ?? props.service.id,
        },
      ]
    : []),
])

const stats = computed(() => [
  {
    value:
      enhancement.value.recordCount === undefined
        ? '—'
        : number(enhancement.value.recordCount),
    label: t('discovery.distribution.facts.records'),
  },
])

const details = computed<FactItem[]>(() => {
  const bbox = validBbox(enhancement.value.bbox)
    ? enhancement.value.bbox
    : undefined
  return [
    {
      label: t('discovery.distribution.facts.coverage'),
      value:
        coverage(enhancement.value.temporal) ||
        t('discovery.distribution.facts.notApplicable'),
    },
    ...(bbox
      ? [
          {
            label: t('discovery.distribution.facts.extent'),
            value: bbox.map((edge) => edge.toFixed(4)).join(', '),
            mono: true,
          },
        ]
      : []),
    {
      label: t('discovery.distribution.facts.modified'),
      value:
        date(enhancement.value.modified) ||
        t('discovery.distribution.facts.unknown'),
    },
  ]
})

const facts = computed<FactItem[]>(() =>
  enhancement.value.facts.map((fact) => ({
    label: labelIn(fact.label, lang.value) ?? fact.key,
    value: formatFactValue(fact.value, fact.unit, lang.value),
  })),
)

const others = computed(() =>
  props.siblings.filter((sibling) => sibling.id !== props.distribution.id),
)
const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
    <div class="flex min-w-0 flex-col gap-8">
      <ReachabilityLine
        :health="distribution.health"
        :probe="distribution.latestProbe"
        :unreachable-since="distribution.unreachableSince"
      />

      <InlineNotice v-if="notLive">
        {{
          t('discovery.distribution.realtimeNote', {
            mediaType: distribution.mediaType,
          })
        }}
      </InlineNotice>

      <section aria-labelledby="endpoint">
        <h2 id="endpoint" class="text-heading mb-3">
          {{ t('discovery.distribution.endpoints.title') }}
        </h2>
        <FactList variant="wide" :items="endpoint">
          <template #value="{ item }">
            <a
              v-if="item.mono && item.value === distribution.accessURL"
              :href="distribution.accessURL"
              :class="[
                'text-body-sm break-all font-mono underline underline-offset-2',
                focusRing,
              ]"
            >
              {{ item.value }}
            </a>
            <span v-else :class="item.mono ? 'text-body-sm font-mono' : ''">
              {{ item.value }}
            </span>
          </template>
        </FactList>
        <p v-if="service?.endpointDescription" class="mt-3">
          <SmartLink
            :href="service.endpointDescription"
            :class="['font-bold underline underline-offset-2', focusRing]"
          >
            {{ t('discovery.distribution.endpoints.documentation') }}
          </SmartLink>
        </p>
      </section>

      <section aria-labelledby="providers">
        <h2 id="providers" class="text-heading">
          {{ t('discovery.distribution.providerList.title') }}
          <span class="text-ink-muted font-normal">{{
            distribution.providers.length
          }}</span>
        </h2>
        <p class="text-body text-ink-muted mb-3 mt-1">
          {{ t('discovery.distribution.providerList.hint') }}
        </p>
        <ProviderList :providers="distribution.providers" />
      </section>

      <section v-if="isArchive" aria-labelledby="parts">
        <h2 id="parts" class="text-heading mb-3">
          {{ t('discovery.distribution.parts.title') }}
        </h2>
        <p v-if="!parts.length" class="text-body text-ink-muted">
          {{ t('discovery.distribution.parts.none') }}
        </p>
        <PartsTable
          v-else
          :parts="parts"
          :has-more="hasMoreParts"
          :loading-more="loadingParts"
          @more="$emit('moreParts')"
        />
      </section>

      <section aria-labelledby="facts">
        <h2 id="facts" class="text-heading mb-3">
          {{ t('discovery.distribution.facts.title') }}
        </h2>
        <p v-if="!facts.length" class="text-body text-ink-muted">
          {{ t('discovery.distribution.facts.none') }}
        </p>
        <FactList v-else variant="wide" :items="facts" />
      </section>
    </div>

    <aside class="flex min-w-0 flex-col gap-5">
      <Panel :title="t('discovery.distribution.summary')">
        <StatGrid :items="stats" />
      </Panel>
      <Panel>
        <FactList :items="details" />
      </Panel>
      <Panel v-if="others.length" :title="t('discovery.distribution.others')">
        <ul>
          <li
            v-for="other in others"
            :key="other.id"
            class="border-line border-t first:border-t-0"
          >
            <SmartLink
              :href="href(other.id)"
              :class="[
                'hover:text-ink-muted flex items-baseline justify-between gap-4 py-3.5',
                focusRing,
              ]"
            >
              <span class="font-bold">{{ labelIn(other.title, lang) }}</span>
              <span class="text-ink-muted shrink-0">{{
                labels.standard(other.standard.name)
              }}</span>
            </SmartLink>
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</template>
