<script setup lang="ts">
import { Search } from '@lucide/vue'
import { SchemaTable, TextInput } from '@odh/design-system'
import {
  filterRows,
  schemaRows,
  type DistributionSchema,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

const props = defineProps<{ schema: DistributionSchema }>()

// Long schemas show this many rows and fold the rest behind "show all".
const visibleRows = 40

const { t } = useMessages()
const { number } = useContentLanguage()
const query = ref('')

const rows = computed(() => schemaRows(props.schema.fields))
const shown = computed(() => filterRows(rows.value, query.value))

const labels = computed(() => ({
  field: t('discovery.distribution.schema.field'),
  type: t('discovery.distribution.schema.type'),
  completeness: t('discovery.distribution.schema.completeness'),
  distinct: t('discovery.distribution.schema.distinct'),
  inspect: '',
  null: t('discovery.distribution.schema.null'),
}))
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <h2 class="text-kpi">{{ t('discovery.distribution.schema.title') }}</h2>
      <p class="text-body text-ink-muted">
        {{
          t('discovery.distribution.schema.intro', {
            count: number(schema.recordCount),
          })
        }}
      </p>
    </div>
    <div class="max-w-xl">
      <TextInput
        v-model="query"
        :label="t('discovery.distribution.schema.search')"
        hide-label
        size="lg"
        :placeholder="t('discovery.distribution.schema.searchPlaceholder')"
      >
        <template #leading><Search /></template>
      </TextInput>
    </div>
    <SchemaTable
      v-if="shown.length"
      :fields="shown"
      :inspectable="false"
      :limit="visibleRows"
      :labels="labels"
      :caption="t('discovery.distribution.schema.caption')"
      :show-all-label="
        (total: number) =>
          t('discovery.distribution.schema.showAll', { count: number(total) })
      "
      :show-fewer-label="t('discovery.distribution.schema.showFewer')"
    />
    <p v-else class="text-body text-ink-muted">
      {{ t('discovery.distribution.schema.none', { query }) }}
    </p>
  </div>
</template>
