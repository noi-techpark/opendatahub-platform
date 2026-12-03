<script setup lang="ts">
import {
  FactList,
  Panel,
  SmartLink,
  Tag,
  focusRing,
  type FactItem,
} from 'opendatahub-vue-design'
import {
  factListLimit,
  factRows,
  localized,
  providerLicenses,
  schemaRows,
  summarize,
  type Dataset,
  type Distribution,
  type DistributionSchema,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import AccessTag from '../AccessTag.vue'
import { lifecycleTones } from '../presentation.ts'

const props = defineProps<{
  distribution: Distribution
  dataset: Dataset | undefined
  schema: DistributionSchema | null | undefined
}>()

const { t } = useMessages()
const { lang, date, coverage, number } = useContentLanguage()
const labels = useLabels()

type DetailKey =
  | 'coverage'
  | 'license'
  | 'format'
  | 'version'
  | 'entity'
  | 'producer'
  | 'modified'
  | 'records'
  | 'fields'

interface Row extends FactItem {
  id: string
  kind?: 'lifecycle' | 'dataset' | 'access'
  all?: string[]
}

const enhancement = computed(() => props.distribution.enhancement)
const closed = computed(() =>
  props.distribution.providers.some((provider) => provider.closed),
)

function producer() {
  const providers = props.distribution.providers
  const first = summarize(
    providers.map((provider) => provider.name),
    1,
  ).shown[0]
  if (providers.length < 2) return first ?? ''
  return t('discovery.distribution.facts.producerMore', {
    count: providers.length,
    name: first ?? '',
  })
}

const standard = computed(() => props.distribution.standard)

const described = computed<Row[]>(() => {
  const timeCoverage = coverage(enhancement.value.temporal)
  const licenses = providerLicenses(props.distribution.providers)
  const records = enhancement.value.recordCount
  const fields = props.schema ? schemaRows(props.schema.fields).length : 0
  const row = (key: DetailKey, value: string): Row[] =>
    value
      ? [{ id: key, label: t(`discovery.distribution.facts.${key}`), value }]
      : []
  return [
    ...row('coverage', timeCoverage),
    // The supported lifecycle is the ordinary state and is not said.
    ...(props.distribution.lifecycle === 'supported'
      ? []
      : [
          {
            id: 'lifecycle',
            label: t('discovery.distribution.facts.lifecycle'),
            kind: 'lifecycle' as const,
          },
        ]),
    {
      id: 'availability',
      label: t('discovery.distribution.facts.availability'),
      value: closed.value
        ? t('discovery.access.closed')
        : t('discovery.access.open'),
      kind: 'access' as const,
    },
    ...row('license', licenses.join(', ')),
    ...row(
      'format',
      `${labels.standard(standard.value.name)} · ${props.distribution.mediaType}`,
    ),
    ...row('version', standard.value.version ?? ''),
    ...row('entity', standard.value.entity ?? ''),
    ...row('producer', producer()),
    ...row(
      'modified',
      date(enhancement.value.modified) ||
        t('discovery.distribution.facts.unknown'),
    ),
    ...row('records', records ? number(records) : ''),
    ...row('fields', fields ? number(fields) : ''),
  ]
})

const items = computed<Row[]>(() => {
  const dataset: Row = {
    id: 'dataset',
    label: t('discovery.distribution.facts.dataset'),
    kind: 'dataset',
  }
  const taken = new Set([...described.value, dataset].map((row) => row.label))
  const facts = factRows(enhancement.value.facts, lang.value)
    .filter((fact) => !taken.has(fact.label))
    .map((fact) => ({
      id: `fact:${fact.key}`,
      label: fact.label,
      value: fact.value,
      all: fact.all,
    }))
  return [...described.value, ...facts, dataset]
})

// The value slot hands back the very object of `items`, so its extra fields are there.
const rowOf = (item: FactItem) => item as Row

const expanded = ref(new Set<string>())
function toggle(id: string) {
  const next = new Set(expanded.value)
  if (!next.delete(id)) next.add(id)
  expanded.value = next
}
const hidden = (row: Row) => (row.all?.length ?? 0) - factListLimit

const datasetTitle = computed(() =>
  props.dataset
    ? localized(props.dataset.detail, lang.value).title
    : props.distribution.datasetId,
)
const datasetHref = computed(
  () => `/datasets/${encodeURIComponent(props.distribution.datasetId)}`,
)
</script>

<template>
  <Panel :title="t('discovery.distribution.aboutTitle')">
    <FactList :items="items">
      <template #value="{ item }">
        <Tag
          v-if="rowOf(item).kind === 'lifecycle'"
          :tone="lifecycleTones[distribution.lifecycle]"
        >
          {{ labels.lifecycle(distribution.lifecycle) }}
        </Tag>
        <AccessTag
          v-else-if="rowOf(item).kind === 'access'"
          :access="closed ? 'closed' : 'open'"
          show-open
        />
        <SmartLink
          v-else-if="rowOf(item).kind === 'dataset'"
          :href="datasetHref"
          :class="['font-bold underline underline-offset-2', focusRing]"
        >
          {{ datasetTitle }}
        </SmartLink>
        <template v-else-if="rowOf(item).all">
          <span>{{
            expanded.has(rowOf(item).id)
              ? rowOf(item).all?.join(', ')
              : item.value
          }}</span>
          <button
            type="button"
            :aria-expanded="expanded.has(rowOf(item).id)"
            :aria-label="
              expanded.has(rowOf(item).id)
                ? t('discovery.distribution.facts.showLessOf', {
                    label: item.label,
                  })
                : t('discovery.distribution.facts.more', {
                    count: hidden(rowOf(item)),
                    label: item.label,
                  })
            "
            :class="[
              'rounded-inner bg-surface-muted hover:bg-surface-sunken text-caption ml-1.5 px-1.5 font-bold',
              focusRing,
            ]"
            @click="toggle(rowOf(item).id)"
          >
            {{
              expanded.has(rowOf(item).id)
                ? t('discovery.distribution.facts.showLess')
                : `+${hidden(rowOf(item))}`
            }}
          </button>
        </template>
        <span v-else>{{ item.value }}</span>
      </template>
    </FactList>
  </Panel>
</template>
