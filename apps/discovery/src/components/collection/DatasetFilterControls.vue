<script setup lang="ts">
import { Search } from '@lucide/vue'
import {
  Checkbox,
  ChoiceChip,
  FilterGroup,
  SegmentedControl,
  Select,
  TextInput,
} from 'opendatahub-vue-design'
import {
  datasetSorts,
  type DatasetAccess,
  type DatasetSort,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import type { useDatasetTable } from '../../composables/use-dataset-table.ts'

const props = defineProps<{ table: ReturnType<typeof useDatasetTable> }>()

type Facet = 'standard' | 'nature' | 'lifecycle' | 'provider' | 'license'

const { t } = useMessages()
const labels = useLabels()
const { number } = useContentLanguage()

const state = computed(() => props.table.state.value)
const count = (facet: keyof typeof props.table.counts.value, value: string) =>
  props.table.counts.value[facet].get(value) ?? 0
const selected = (facet: Facet, value: string) =>
  state.value[facet].some((item) => item === value)
const unavailable = (facet: Facet, value: string) =>
  !selected(facet, value) && count(facet, value) === 0

const accessOptions = computed(() =>
  (['all', 'open', 'closed'] as const).map((value) => ({
    value,
    label: `${t(`discovery.collection.table.access.${value}`)} ${number(props.table.accessCounts.value[value])}`,
  })),
)
const sortOptions = computed(() =>
  datasetSorts.map((value) => ({
    value,
    label: t(`discovery.collection.table.sort.${value}`),
  })),
)

const providerQuery = ref('')
const providers = computed(() => {
  const needle = providerQuery.value.trim().toLowerCase()
  return props.table.providers.value.filter((provider) =>
    [provider.name, ...provider.technicalProviders].some((name) =>
      name.toLowerCase().includes(needle),
    ),
  )
})

const mediaOptions = computed(() => [
  { value: '', label: t('discovery.collection.table.groups.anyMediaType') },
  ...props.table.available.value.media.map((media) => ({
    value: media,
    label: `${media} (${count('media', media)})`,
  })),
])
</script>

<template>
  <div class="grid gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
    <div class="flex flex-col gap-6">
      <FilterGroup
        v-if="table.accessOffered.value"
        :title="t('discovery.collection.table.access.label')"
      >
        <SegmentedControl
          :model-value="table.access.value ?? 'all'"
          :options="accessOptions"
          @update:model-value="
            table.setAccess(
              $event === 'all' ? undefined : ($event as DatasetAccess),
            )
          "
        />
      </FilterGroup>

      <FilterGroup :title="t('discovery.collection.table.groups.sort')">
        <Select
          :model-value="state.sort"
          :label="t('discovery.collection.table.sortLabel')"
          :prefix="t('discovery.collection.table.sortPrefix')"
          block
          :options="sortOptions"
          @update:model-value="table.setSort($event as DatasetSort)"
        />
      </FilterGroup>

      <FilterGroup :title="t('discovery.collection.table.groups.format')">
        <template #aside>{{
          t('discovery.collection.table.groups.formatHint')
        }}</template>
        <div class="flex flex-col gap-2.5">
          <Checkbox
            v-for="value in table.available.value.standard"
            :key="value"
            :model-value="selected('standard', value)"
            :label="labels.standard(value)"
            :count="count('standard', value)"
            :disabled="unavailable('standard', value)"
            @update:model-value="table.toggle('standard', value, $event)"
          />
        </div>
        <div class="mt-3">
          <Select
            :model-value="state.media"
            :label="t('discovery.collection.table.groups.mediaType')"
            :prefix="`${t('discovery.collection.table.groups.mediaType')}:`"
            block
            :options="mediaOptions"
            @update:model-value="table.setMedia($event ?? '')"
          />
        </div>
      </FilterGroup>
    </div>

    <div class="flex flex-col gap-6">
      <FilterGroup :title="t('discovery.collection.table.groups.type')">
        <template #aside>{{
          t('discovery.collection.table.groups.typeHint')
        }}</template>
        <div class="flex flex-wrap gap-1.5">
          <ChoiceChip
            v-for="value in table.available.value.nature"
            :key="value"
            :selected="selected('nature', value)"
            :disabled="unavailable('nature', value)"
            @update:selected="table.toggle('nature', value, $event)"
          >
            {{ labels.nature(value) }}
            <span class="ml-1.5 opacity-70">{{ count('nature', value) }}</span>
          </ChoiceChip>
        </div>
      </FilterGroup>

      <FilterGroup :title="t('discovery.collection.table.groups.lifecycle')">
        <div class="flex flex-wrap gap-1.5">
          <ChoiceChip
            v-for="value in table.available.value.lifecycle"
            :key="value"
            :selected="selected('lifecycle', value)"
            :disabled="unavailable('lifecycle', value)"
            @update:selected="table.toggle('lifecycle', value, $event)"
          >
            {{ labels.lifecycle(value) }}
            <span class="ml-1.5 opacity-70">{{
              count('lifecycle', value)
            }}</span>
          </ChoiceChip>
        </div>
      </FilterGroup>
    </div>

    <div class="flex flex-col gap-6 md:col-span-2 xl:col-span-1">
      <FilterGroup
        v-if="table.providers.value.length"
        :title="t('discovery.collection.table.groups.provider')"
      >
        <template #aside>
          {{
            state.provider.length
              ? t('discovery.collection.table.groups.providerSelected', {
                  count: state.provider.length,
                })
              : table.providers.value.length === 1
                ? t('discovery.collection.table.groups.providerTotalOne')
                : t('discovery.collection.table.groups.providerTotal', {
                    count: table.providers.value.length,
                  })
          }}
        </template>
        <TextInput
          v-model="providerQuery"
          :label="t('discovery.collection.table.groups.findProvider')"
          hide-label
          autocomplete="off"
          :placeholder="t('discovery.collection.table.groups.findProvider')"
        >
          <template #leading><Search /></template>
        </TextInput>
        <div
          class="mt-2.5 flex max-h-40 flex-col gap-2.5 overflow-y-auto pr-1"
          role="group"
          :aria-label="t('discovery.collection.table.groups.providerList')"
          tabindex="0"
        >
          <Checkbox
            v-for="provider in providers"
            :key="provider.name"
            :model-value="selected('provider', provider.name)"
            :label="provider.name"
            :count="count('provider', provider.name)"
            :disabled="unavailable('provider', provider.name)"
            @update:model-value="
              table.toggle('provider', provider.name, $event)
            "
          />
          <p v-if="!providers.length" class="text-body-sm text-ink-muted">
            {{
              t('discovery.collection.table.groups.noProvider', {
                query: providerQuery,
              })
            }}
          </p>
        </div>
      </FilterGroup>

      <FilterGroup
        v-if="table.available.value.license.length"
        :title="t('discovery.collection.table.groups.license')"
      >
        <template #aside>{{
          t('discovery.collection.table.groups.licenseHint')
        }}</template>
        <div class="flex flex-wrap gap-1.5">
          <ChoiceChip
            v-for="value in table.available.value.license"
            :key="value"
            :selected="selected('license', value)"
            :disabled="unavailable('license', value)"
            @update:selected="table.toggle('license', value, $event)"
          >
            {{ labels.license(value) }}
            <span class="ml-1.5 opacity-70">{{ count('license', value) }}</span>
          </ChoiceChip>
        </div>
      </FilterGroup>
    </div>
  </div>
</template>
