<script setup lang="ts">
import {
  DataTable,
  SmartLink,
  Tag,
  focusRing,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import {
  accessPlanOf,
  accessRequestPath,
  labelIn,
  langOf,
  providersOf,
  type DatasetSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { useLicenseText } from '../../composables/use-license-text.ts'
import { lifecycleTones, natureIcons } from '../presentation.ts'
import DatasetAccessCell from './DatasetAccessCell.vue'
import DatasetProviderList from './DatasetProviderList.vue'
import DatasetSummaryCell from './DatasetSummaryCell.vue'

const props = defineProps<{
  datasets: DatasetSummary[]
  /** Whether the Access column is drawn: a collection that is open throughout has nothing to say in it. */
  showAccess: boolean
  /**
   * Collection titles by id. Given, a Collection column takes the place of the Provider column, for a list
   * of one provider's datasets; a collection still loading shows its id.
   */
  collections?: Map<string, string>
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()
const licenseText = useLicenseText()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.collection.columns.name'),
    class: 'w-[26%]',
    mobile: 'title',
  },
  {
    key: 'standard',
    label: t('discovery.collection.columns.standard'),
    class: 'w-[13%]',
    mobile: 'meta',
  },
  {
    key: 'nature',
    label: t('discovery.collection.columns.nature'),
    class: 'w-[13%]',
    mobile: 'meta',
  },
  props.collections
    ? {
        key: 'collection',
        label: t('discovery.provider.collectionColumn'),
        class: 'w-[17%]',
        mobile: 'field' as const,
      }
    : {
        key: 'providers',
        label: t('discovery.collection.columns.provider'),
        class: 'w-[17%]',
        mobile: 'field' as const,
      },
  ...(props.showAccess
    ? [
        {
          key: 'access',
          label: t('discovery.collection.columns.access'),
          class: 'w-[17%]',
          mobile: 'meta' as const,
        },
      ]
    : []),
  {
    key: 'license',
    label: t('discovery.collection.columns.license'),
    class: 'w-[14%]',
    mobile: 'hidden',
  },
])

const href = (id: string) => `/datasets/${encodeURIComponent(id)}`

const rows = computed(() =>
  props.datasets.map((dataset) => ({
    id: dataset.id,
    name: labelIn(dataset.title, lang.value) ?? dataset.id,
    lang: langOf(dataset.title, lang.value),
    standard: labels.standard(dataset.standard.name),
    nature: labels.nature(dataset.nature),
    natureKey: dataset.nature,
    providers: providersOf(dataset),
    collection:
      props.collections?.get(dataset.collectionId) ?? dataset.collectionId,
    licenses: [
      ...new Set(providersOf(dataset).map((entry) => licenseText(entry))),
    ].join(', '),
    closed: dataset.closed,
    // A card skips an empty meta cell, so an open dataset has no Access line on a phone.
    access: dataset.closed ? 'closed' : '',
    requestHref: accessPlanOf([dataset]).targets.length
      ? accessRequestPath('dataset', dataset.id)
      : undefined,
    lifecycle: dataset.lifecycle,
  })),
)
</script>

<template>
  <DataTable
    :caption="t('discovery.collection.datasetsLabel')"
    row-key="id"
    dense
    min-width="min-w-[760px]"
    linked-rows
    :columns="columns"
    :rows="rows"
  >
    <template #cell-name="{ row }">
      <!-- A wrapped title puts the tag at the start of its own line, under the title's first letter. -->
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <SmartLink
          :href="href(row.id)"
          :lang="row.lang"
          data-row-link
          :data-tour="`dataset-link-${row.id}`"
          :class="['font-bold hover:underline', focusRing]"
        >
          {{ row.name }}
        </SmartLink>
        <Tag
          v-if="row.lifecycle !== 'supported'"
          :tone="lifecycleTones[row.lifecycle]"
        >
          {{ labels.lifecycle(row.lifecycle) }}
        </Tag>
      </span>
    </template>
    <template #cell-standard="{ row }">
      <Tag tone="muted" class="whitespace-nowrap">{{ row.standard }}</Tag>
    </template>
    <template #cell-nature="{ row }">
      <span
        class="text-ink-muted text-body-sm inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        <component
          :is="natureIcons[row.natureKey]"
          class="size-3.5 shrink-0"
          aria-hidden="true"
        />{{ row.nature }}
      </span>
    </template>
    <template #cell-providers="{ row, placement }">
      <DatasetSummaryCell
        v-if="placement === 'cell'"
        :providers="row.providers"
        show="provider"
      />
      <DatasetProviderList v-else :providers="row.providers" />
    </template>
    <template #cell-collection="{ row, placement }">
      <span :class="placement === 'cell' ? 'font-semibold' : ''">{{
        row.collection
      }}</span>
      <span
        v-if="placement !== 'cell'"
        class="text-caption text-ink-muted block"
      >
        <span class="sr-only"
          >{{ t('discovery.collection.columns.license') }}: </span
        >{{ row.licenses }}
      </span>
    </template>
    <template #cell-access="{ row }">
      <DatasetAccessCell
        :closed="row.closed"
        :request-href="row.requestHref"
        :title="row.name"
      />
    </template>
    <template #cell-license="{ row }">
      <DatasetSummaryCell :providers="row.providers" show="license" />
    </template>
    <template #footer>
      <slot name="footer" />
    </template>
  </DataTable>
</template>
