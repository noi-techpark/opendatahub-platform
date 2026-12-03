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
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { useLicenseText } from '../../composables/use-license-text.ts'
import { lifecycleTones, natureIcons } from '../presentation.ts'
import DistributionAccessCell from './DistributionAccessCell.vue'
import DistributionProviderList from './DistributionProviderList.vue'
import DistributionSummaryCell from './DistributionSummaryCell.vue'

const props = defineProps<{
  distributions: DistributionSummary[]
  /** Whether the Access column is drawn: a dataset that is open throughout has nothing to say in it. */
  showAccess: boolean
  /**
   * Dataset titles by id. Given, a Dataset column takes the place of the Provider column, for a list
   * of one provider's distributions; a dataset still loading shows its id.
   */
  datasets?: Map<string, string>
}>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()
const licenseText = useLicenseText()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.dataset.columns.name'),
    class: 'w-[26%]',
    mobile: 'title',
  },
  {
    key: 'standard',
    label: t('discovery.dataset.columns.standard'),
    class: 'w-[13%]',
    mobile: 'meta',
  },
  {
    key: 'nature',
    label: t('discovery.dataset.columns.nature'),
    class: 'w-[13%]',
    mobile: 'meta',
  },
  props.datasets
    ? {
        key: 'dataset',
        label: t('discovery.provider.datasetColumn'),
        class: 'w-[17%]',
        mobile: 'field' as const,
      }
    : {
        key: 'providers',
        label: t('discovery.dataset.columns.provider'),
        class: 'w-[17%]',
        mobile: 'field' as const,
      },
  ...(props.showAccess
    ? [
        {
          key: 'access',
          label: t('discovery.dataset.columns.access'),
          class: 'w-[17%]',
          mobile: 'meta' as const,
        },
      ]
    : []),
  {
    key: 'license',
    label: t('discovery.dataset.columns.license'),
    class: 'w-[14%]',
    mobile: 'hidden',
  },
])

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`

const rows = computed(() =>
  props.distributions.map((distribution) => ({
    id: distribution.id,
    name: labelIn(distribution.title, lang.value) ?? distribution.id,
    lang: langOf(distribution.title, lang.value),
    standard: labels.standard(distribution.standard.name),
    nature: labels.nature(distribution.nature),
    natureKey: distribution.nature,
    providers: providersOf(distribution),
    dataset:
      props.datasets?.get(distribution.datasetId) ?? distribution.datasetId,
    licenses: [
      ...new Set(providersOf(distribution).map((entry) => licenseText(entry))),
    ].join(', '),
    closed: distribution.closed,
    // A card skips an empty meta cell, so an open distribution has no Access line on a phone.
    access: distribution.closed ? 'closed' : '',
    requestHref: accessPlanOf([distribution]).targets.length
      ? accessRequestPath('distribution', distribution.id)
      : undefined,
    lifecycle: distribution.lifecycle,
  })),
)
</script>

<template>
  <DataTable
    :caption="t('discovery.dataset.distributionsLabel')"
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
      <DistributionSummaryCell
        v-if="placement === 'cell'"
        :providers="row.providers"
        show="provider"
      />
      <DistributionProviderList v-else :providers="row.providers" />
    </template>
    <template #cell-dataset="{ row, placement }">
      <span :class="placement === 'cell' ? 'font-semibold' : ''">{{
        row.dataset
      }}</span>
      <span
        v-if="placement !== 'cell'"
        class="text-caption text-ink-muted block"
      >
        <span class="sr-only"
          >{{ t('discovery.dataset.columns.license') }}: </span
        >{{ row.licenses }}
      </span>
    </template>
    <template #cell-access="{ row }">
      <DistributionAccessCell
        :closed="row.closed"
        :request-href="row.requestHref"
        :title="row.name"
      />
    </template>
    <template #cell-license="{ row }">
      <DistributionSummaryCell :providers="row.providers" show="license" />
    </template>
    <template #footer>
      <slot name="footer" />
    </template>
  </DataTable>
</template>
