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
  type Collection,
  type Dataset,
  type DatasetSchema,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import AccessTag from '../AccessTag.vue'
import { lifecycleTones } from '../presentation.ts'

const props = defineProps<{
  dataset: Dataset
  collection: Collection | undefined
  schema: DatasetSchema | null | undefined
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
  kind?: 'lifecycle' | 'collection' | 'access'
  all?: string[]
}

const enhancement = computed(() => props.dataset.enhancement)
const closed = computed(() =>
  props.dataset.providers.some((provider) => provider.closed),
)

function producer() {
  const providers = props.dataset.providers
  const first = summarize(
    providers.map((provider) => provider.name),
    1,
  ).shown[0]
  if (providers.length < 2) return first ?? ''
  return t('discovery.dataset.facts.producerMore', {
    count: providers.length,
    name: first ?? '',
  })
}

const standard = computed(() => props.dataset.standard)

const described = computed<Row[]>(() => {
  const timeCoverage = coverage(enhancement.value.temporal)
  const licenses = providerLicenses(props.dataset.providers)
  const records = enhancement.value.recordCount
  const fields = props.schema ? schemaRows(props.schema.fields).length : 0
  const row = (key: DetailKey, value: string): Row[] =>
    value
      ? [{ id: key, label: t(`discovery.dataset.facts.${key}`), value }]
      : []
  return [
    ...row('coverage', timeCoverage),
    // The supported lifecycle is the ordinary state and is not said.
    ...(props.dataset.lifecycle === 'supported'
      ? []
      : [
          {
            id: 'lifecycle',
            label: t('discovery.dataset.facts.lifecycle'),
            kind: 'lifecycle' as const,
          },
        ]),
    {
      id: 'availability',
      label: t('discovery.dataset.facts.availability'),
      value: closed.value
        ? t('discovery.access.closed')
        : t('discovery.access.open'),
      kind: 'access' as const,
    },
    ...row('license', licenses.join(', ')),
    ...row(
      'format',
      `${labels.standard(standard.value.name)} · ${props.dataset.mediaType}`,
    ),
    ...row('version', standard.value.version ?? ''),
    ...row('entity', standard.value.entity ?? ''),
    ...row('producer', producer()),
    ...row(
      'modified',
      date(enhancement.value.modified) || t('discovery.dataset.facts.unknown'),
    ),
    ...row('records', records ? number(records) : ''),
    ...row('fields', fields ? number(fields) : ''),
  ]
})

const items = computed<Row[]>(() => {
  const collection: Row = {
    id: 'collection',
    label: t('discovery.dataset.facts.collection'),
    kind: 'collection',
  }
  const taken = new Set(
    [...described.value, collection].map((row) => row.label),
  )
  const facts = factRows(enhancement.value.facts, lang.value)
    .filter((fact) => !taken.has(fact.label))
    .map((fact) => ({
      id: `fact:${fact.key}`,
      label: fact.label,
      value: fact.value,
      all: fact.all,
    }))
  return [...described.value, ...facts, collection]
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

const collectionTitle = computed(() =>
  props.collection
    ? localized(props.collection.detail, lang.value).title
    : props.dataset.collectionId,
)
const collectionHref = computed(
  () => `/collections/${encodeURIComponent(props.dataset.collectionId)}`,
)
</script>

<template>
  <Panel :title="t('discovery.dataset.aboutTitle')">
    <FactList :items="items">
      <template #value="{ item }">
        <Tag
          v-if="rowOf(item).kind === 'lifecycle'"
          :tone="lifecycleTones[dataset.lifecycle]"
        >
          {{ labels.lifecycle(dataset.lifecycle) }}
        </Tag>
        <AccessTag
          v-else-if="rowOf(item).kind === 'access'"
          :access="closed ? 'closed' : 'open'"
          show-open
        />
        <SmartLink
          v-else-if="rowOf(item).kind === 'collection'"
          :href="collectionHref"
          :class="['font-bold underline underline-offset-2', focusRing]"
        >
          {{ collectionTitle }}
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
                ? t('discovery.dataset.facts.showLessOf', {
                    label: item.label,
                  })
                : t('discovery.dataset.facts.more', {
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
                ? t('discovery.dataset.facts.showLess')
                : `+${hidden(rowOf(item))}`
            }}
          </button>
        </template>
        <span v-else>{{ item.value }}</span>
      </template>
    </FactList>
  </Panel>
</template>
