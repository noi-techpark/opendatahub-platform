<script setup lang="ts">
import { createCatalogClient } from '@opendatahub/api'
import { changelogSubjectTypes, subjectLabels } from '@opendatahub/catalog-ui'
import {
  ChangelogSubjectPicker,
  useSubjectRegistry,
} from '@opendatahub/catalog-ui/vue/changelog'
import { changelogMessages } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { RemovableChip } from 'opendatahub-vue-design'
import { computed } from 'vue'
import { useAppContext } from '../../context.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'

const props = defineProps<{ label: string; hint?: string; max: number }>()

const model = defineModel<string[]>({ required: true })

const { t } = useMessages()
const { config } = useAppContext()
const environment = useWidgetEnvironment()
const subjects = useSubjectRegistry(
  createCatalogClient(config),
  changelogSubjectTypes,
  environment.lang,
)

const labels = computed(() =>
  subjectLabels(
    subjects.registry.value.options,
    (type) => changelogMessages[environment.lang.value].subjectTypes[type],
  ),
)
const chipLabel = (key: string) => labels.value.get(key) ?? key
const atMax = computed(() => model.value.length >= props.max)

function pick(key: string) {
  if (!model.value.includes(key) && !atMax.value) {
    model.value = [...model.value, key]
  }
}

const remove = (key: string) =>
  (model.value = model.value.filter((entry) => entry !== key))
</script>

<template>
  <div class="flex flex-col gap-2">
    <ChangelogSubjectPicker
      :registry="subjects.registry.value"
      :lang="environment.lang.value"
      :label="label"
      :hint="hint"
      :disabled="atMax"
      :placeholder="t('dashboard.options.subjectsSearch')"
      clear-on-pick
      @pick="pick"
    />
    <p
      v-if="subjects.state.value === 'loading'"
      class="text-body-sm text-ink-muted"
      role="status"
    >
      {{ t('dashboard.options.subjectsLoading') }}
    </p>
    <p
      v-else-if="subjects.state.value === 'error'"
      class="text-body-sm text-danger"
      role="alert"
    >
      {{ t('dashboard.options.subjectsFailed') }}
    </p>
    <ul
      v-if="model.length"
      class="flex flex-wrap gap-2"
      :aria-label="t('dashboard.options.subjectsChosen')"
    >
      <li v-for="key in model" :key="key">
        <RemovableChip
          :label="chipLabel(key)"
          :remove-label="t('dashboard.options.removeShort')"
          @remove="remove(key)"
        />
      </li>
    </ul>
    <p v-else class="text-body-sm text-ink-muted">
      {{ t('dashboard.options.subjectsNone') }}
    </p>
  </div>
</template>
