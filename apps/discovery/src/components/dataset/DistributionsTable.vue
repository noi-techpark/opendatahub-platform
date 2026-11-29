<script setup lang="ts">
import {
  DataTable,
  SmartLink,
  focusRing,
  type DataTableColumn,
} from 'opendatahub-vue-design'
import {
  labelIn,
  langOf,
  providersOf,
  type DistributionSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import DistributionProviderList from './DistributionProviderList.vue'
import DistributionStatus from './DistributionStatus.vue'
import DistributionSummaryCell from './DistributionSummaryCell.vue'

const props = defineProps<{ distributions: DistributionSummary[] }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()

const columns = computed<DataTableColumn[]>(() => [
  {
    key: 'name',
    label: t('discovery.dataset.columns.name'),
    class: 'w-[28%]',
    mobile: 'title',
  },
  {
    key: 'format',
    label: t('discovery.dataset.columns.format'),
    class: 'w-[12%]',
    mobile: 'meta',
  },
  {
    key: 'nature',
    label: t('discovery.dataset.columns.type'),
    class: 'w-[8%]',
    mobile: 'meta',
  },
  {
    key: 'providers',
    label: t('discovery.dataset.columns.provider'),
    class: 'w-[17%]',
    mobile: 'field',
  },
  {
    key: 'license',
    label: t('discovery.dataset.columns.license'),
    class: 'w-[13%]',
    mobile: 'hidden',
  },
  {
    key: 'lifecycle',
    label: t('discovery.dataset.columns.status'),
    class: 'w-[22%]',
    mobile: 'field',
  },
])

const rows = computed(() =>
  props.distributions.map((distribution) => ({
    id: distribution.id,
    name: labelIn(distribution.title, lang.value) ?? distribution.id,
    lang: langOf(distribution.title, lang.value),
    shortId: distribution.id.slice(distribution.datasetId.length + 1),
    format: labels.standard(distribution.standard.name),
    mediaType: distribution.mediaType,
    nature: labels.nature(distribution.nature),
    providers: providersOf(distribution),
    lifecycle: distribution.lifecycle,
    summary: distribution,
  })),
)

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
</script>

<template>
  <DataTable
    :caption="t('discovery.dataset.distributionsLabel')"
    row-key="id"
    dense
    min-width="min-w-[760px]"
    :columns="columns"
    :rows="rows"
  >
    <template #cell-name="{ row, placement }">
      <template v-if="placement === 'cell'">
        <SmartLink
          :href="href(row.id)"
          :lang="row.lang"
          :title="`${row.name}\n${row.shortId}`"
          :class="['block truncate font-bold hover:underline', focusRing]"
        >
          {{ row.name }}
        </SmartLink>
        <span
          class="text-caption text-ink-muted block truncate font-mono font-normal"
        >
          {{ row.shortId }}
        </span>
      </template>
      <template v-else>
        <SmartLink
          :href="href(row.id)"
          :lang="row.lang"
          :class="['block font-bold hover:underline', focusRing]"
        >
          {{ row.name }}
        </SmartLink>
        <span
          class="text-caption text-ink-muted mt-0.5 block break-all font-mono font-normal"
        >
          {{ row.shortId }}
        </span>
      </template>
    </template>
    <template #cell-format="{ row, placement }">
      <template v-if="placement === 'cell'">
        <span
          class="block truncate font-semibold"
          :title="`${row.format}, ${row.mediaType}`"
        >
          {{ row.format }}
        </span>
        <span class="text-caption text-ink-muted block truncate font-mono">
          {{ row.mediaType }}
        </span>
      </template>
      <template v-else>{{ row.format }}</template>
    </template>
    <template #cell-providers="{ row, placement }">
      <DistributionSummaryCell
        v-if="placement === 'cell'"
        :providers="row.providers"
        show="provider"
      />
      <DistributionProviderList v-else :providers="row.providers" />
    </template>
    <template #cell-license="{ row }">
      <DistributionSummaryCell :providers="row.providers" show="license" />
    </template>
    <template #cell-lifecycle="{ row }">
      <DistributionStatus :distribution="row.summary" />
    </template>
    <template #footer>
      <slot name="footer" />
    </template>
  </DataTable>
</template>
