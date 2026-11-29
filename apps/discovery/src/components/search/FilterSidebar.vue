<script setup lang="ts">
import {
  Button,
  Checkbox,
  ChoiceChip,
  FilterGroup,
  SegmentedControl,
  TextInput,
} from 'opendatahub-vue-design'
import {
  datasetLifecycleValues,
  categoryValues,
  natureValues,
  standardNameValues,
} from '@opendatahub/api'
import {
  isCoverageDate,
  temporalInterval,
  type FacetKey,
  type Facets,
  type SearchState,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { useLabels } from '../../composables/use-labels.ts'
import { categoryIcons } from '../presentation.ts'

const props = defineProps<{
  state: SearchState
  facets: Facets | undefined
}>()

const emit = defineEmits<{
  toggle: [key: FacetKey, value: string, on: boolean]
  closed: [closed: boolean | undefined]
  geospatial: [geospatial: boolean | undefined]
  coverage: [from: string, to: string]
  area: []
}>()

const { t } = useMessages()
const labels = useLabels()

// Counts are shown once the search has answered; before that a zero would be a claim.
function count(
  values: { value: string; count: number }[] | undefined,
  value: string,
) {
  if (!props.facets) return undefined
  return values?.find((item) => item.value === value)?.count ?? 0
}

const licenses = computed(() => {
  const listed = (props.facets?.license ?? []).map((item) => item.value)
  return [...new Set([...listed, ...props.state.facets.license])]
})

const geospatial = computed({
  get: () =>
    props.state.geospatial === undefined
      ? undefined
      : props.state.geospatial
        ? 'yes'
        : 'no',
  set: (value: string | undefined) =>
    emit('geospatial', value === undefined ? undefined : value === 'yes'),
})

const from = ref(props.state.from)
const to = ref(props.state.to)
watch(
  () => [props.state.from, props.state.to],
  ([nextFrom, nextTo]) => {
    from.value = nextFrom ?? ''
    to.value = nextTo ?? ''
  },
)

const coverageError = ref<'order' | 'date' | undefined>()
const coverageInvalid = computed(() => coverageError.value !== undefined)

function applyCoverage() {
  const first = from.value.trim()
  const last = to.value.trim()
  const real = (date: string) => date === '' || isCoverageDate(date)
  if (!real(first) || !real(last)) {
    coverageError.value = 'date'
    return
  }
  const [start = '', end = ''] = (temporalInterval(first, last) ?? '').split(
    '/',
  )
  coverageError.value = first && last && start > end ? 'order' : undefined
  if (coverageError.value) return
  emit('coverage', first, last)
}

const selected = (key: FacetKey, value: string) =>
  props.state.facets[key].includes(value)
</script>

<template>
  <FilterGroup :title="t('discovery.search.groups.category')">
    <div class="flex flex-col gap-2.5">
      <Checkbox
        v-for="category in categoryValues"
        :key="category"
        :model-value="selected('category', category)"
        :label="labels.category(category)"
        :count="count(facets?.category, category)"
        @update:model-value="emit('toggle', 'category', category, $event)"
      >
        <template #icon>
          <component :is="categoryIcons[category]" />
        </template>
      </Checkbox>
    </div>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.standard')">
    <template #aside>{{ t('discovery.search.groups.standardHint') }}</template>
    <div class="flex flex-col gap-2.5">
      <Checkbox
        v-for="standard in standardNameValues"
        :key="standard"
        :model-value="selected('standard', standard)"
        :label="labels.standard(standard)"
        :count="count(facets?.standard, standard)"
        @update:model-value="emit('toggle', 'standard', standard, $event)"
      />
    </div>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.nature')">
    <div class="flex flex-col gap-2.5">
      <Checkbox
        v-for="nature in natureValues"
        :key="nature"
        :model-value="selected('nature', nature)"
        :label="labels.nature(nature)"
        :count="count(facets?.nature, nature)"
        @update:model-value="emit('toggle', 'nature', nature, $event)"
      />
    </div>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.lifecycle')">
    <div class="flex flex-col gap-3">
      <Checkbox
        v-for="lifecycle in datasetLifecycleValues"
        :key="lifecycle"
        :model-value="selected('lifecycle', lifecycle)"
        :label="labels.lifecycle(lifecycle)"
        :description="t(`discovery.search.lifecycle.${lifecycle}`)"
        :count="count(facets?.lifecycle, lifecycle)"
        @update:model-value="emit('toggle', 'lifecycle', lifecycle, $event)"
      />
    </div>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.access')">
    <div class="flex flex-wrap gap-1.5">
      <ChoiceChip
        :selected="state.closed === false"
        @update:selected="emit('closed', $event ? false : undefined)"
      >
        {{ t('discovery.access.open')
        }}<template v-if="facets">
          ({{ count(facets.closed, 'false') }})</template
        >
      </ChoiceChip>
      <ChoiceChip
        :selected="state.closed === true"
        @update:selected="emit('closed', $event ? true : undefined)"
      >
        {{ t('discovery.access.closed')
        }}<template v-if="facets">
          ({{ count(facets.closed, 'true') }})</template
        >
      </ChoiceChip>
    </div>
  </FilterGroup>

  <FilterGroup
    v-if="licenses.length"
    :title="t('discovery.search.groups.license')"
  >
    <div class="flex flex-wrap gap-1.5">
      <ChoiceChip
        v-for="license in licenses"
        :key="license"
        :selected="selected('license', license)"
        @update:selected="emit('toggle', 'license', license, $event)"
      >
        {{ license }}
      </ChoiceChip>
    </div>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.coverage')">
    <div class="flex items-center gap-2">
      <TextInput
        v-model="from"
        :label="t('discovery.search.coverage.from')"
        hide-label
        maxlength="10"
        :placeholder="t('discovery.search.coverage.fromPlaceholder')"
        :invalid="coverageInvalid"
        @change="applyCoverage"
      />
      <span aria-hidden="true">–</span>
      <TextInput
        v-model="to"
        :label="t('discovery.search.coverage.to')"
        hide-label
        maxlength="10"
        :placeholder="t('discovery.search.coverage.toPlaceholder')"
        :invalid="coverageInvalid"
        @change="applyCoverage"
      />
    </div>
    <p
      v-if="coverageInvalid"
      role="alert"
      class="text-body-sm text-danger mt-2"
    >
      {{
        coverageError === 'date'
          ? t('discovery.search.coverage.notADate')
          : t('discovery.search.coverage.invalid')
      }}
    </p>
  </FilterGroup>

  <FilterGroup :title="t('discovery.search.groups.geospatial')">
    <template #aside>
      <SegmentedControl
        v-model="geospatial"
        shape="pill"
        allow-deselect
        :aria-label="t('discovery.search.geospatial.label')"
        :options="[
          { value: 'yes', label: t('discovery.search.geospatial.yes') },
          { value: 'no', label: t('discovery.search.geospatial.no') },
        ]"
      />
    </template>
    <Button size="sm" aria-haspopup="dialog" @click="emit('area')">
      {{
        state.shape
          ? t('discovery.search.geospatial.changeArea')
          : t('discovery.search.geospatial.area')
      }}
    </Button>
  </FilterGroup>
</template>
