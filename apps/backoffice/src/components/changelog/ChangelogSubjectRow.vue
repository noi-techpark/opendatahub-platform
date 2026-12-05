<script setup lang="ts">
import { Trash } from '@lucide/vue'
import { Accordion, IconButton } from 'opendatahub-vue-design'
import {
  changelogSubjectTypes,
  parseSubjectKey,
  subjectKey,
  type SubjectRegistry,
} from '@opendatahub/catalog-ui'
import { ChangelogSubjectPicker } from '@opendatahub/catalog-ui/vue/changelog'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import { errorMessage } from '../../catalog/form-error.ts'
import type { Errors } from '../../catalog/forms.ts'
import {
  fieldChanges,
  operationExample,
  takesFields,
  takesOperation,
  type SubjectDraft,
} from '../../changelog/forms.ts'
import SelectField from '../form/SelectField.vue'
import TextField from '../form/TextField.vue'

const subject = defineModel<SubjectDraft>({ required: true })
const props = defineProps<{
  index: number
  registry: SubjectRegistry
  /** Whether the registry has been read: until then no subject is called unregistered. */
  loaded: boolean
  errors: Errors
}>()
defineEmits<{ remove: [] }>()

const { t } = useMessages()
const { current } = useLocale()
const area = 'backoffice.changelog'
const prefix = computed(() => `subjects.${props.index}`)

const typeOptions = computed(() =>
  changelogSubjectTypes.map((type) => ({
    value: type,
    label: t(`changelog.subjectTypes.${type}`),
  })),
)

// Key and text are written in place, as the fields below are: the picker sets both in one tick, and
// a second copy of the subject would drop the first.
const key = computed({
  get: () => (subject.value.id ? subjectKey(subject.value) : undefined),
  set: (value: string | undefined) => {
    subject.value.id = (value && parseSubjectKey(value)?.id) ?? ''
  },
})

const text = computed({
  get: () => subject.value.text,
  set: (value: string) => (subject.value.text = value),
})

// A stored subject whose record the catalog no longer lists: the entry may keep it, as one about a
// removal does, but the editor says so.
const gone = computed(
  () =>
    props.loaded &&
    Boolean(subject.value.id) &&
    !props.registry.unavailable.includes(subject.value.type) &&
    !props.registry.options.some((option) => option.key === key.value),
)

function changeType(type: SubjectDraft['type']) {
  subject.value = { ...subject.value, type, id: '', text: '' }
}

const hasDetails = computed(() =>
  Boolean(
    subject.value.operation ||
    fieldChanges.some((change) => subject.value[change]),
  ),
)
// Open while the subject has details, so a stored operation or field change is never hidden.
const detailsOpen = ref<string>()
watch(
  hasDetails,
  (has) => {
    if (has) detailsOpen.value = 'details'
  },
  { immediate: true },
)
const detailsLabel = computed(() =>
  takesOperation(subject.value.type)
    ? t(`${area}.operationAndFields`)
    : t(`${area}.fieldChanges`),
)
</script>

<template>
  <div class="border-line rounded-control flex flex-col gap-4 border p-4">
    <div class="grid items-end gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto]">
      <SelectField
        :model-value="subject.type"
        :label="t(`${area}.fields.subjectType`)"
        :options="typeOptions"
        @update:model-value="changeType"
      />
      <ChangelogSubjectPicker
        v-model="key"
        v-model:text="text"
        :registry="registry"
        :lang="current"
        :type="subject.type"
        :label="t(`changelog.subjectTypes.${subject.type}`)"
        :placeholder="t(`${area}.hints.subjectName`)"
        :error="errorMessage(errors[`${prefix}.id`], t)"
      />
      <IconButton
        :label="t(`${area}.removeSubject`, { name: subject.text || index + 1 })"
        @click="$emit('remove')"
      >
        <Trash class="size-4" aria-hidden="true" />
      </IconButton>
    </div>
    <p v-if="gone" class="text-body-sm text-warning" role="note">
      {{ t(`${area}.subjectGone`, { id: subject.id }) }}
    </p>
    <Accordion
      v-if="takesFields(subject.type)"
      v-model="detailsOpen"
      :items="[{ value: 'details', label: detailsLabel }]"
    >
      <template #details>
        <div class="flex flex-col gap-3">
          <TextField
            v-if="takesOperation(subject.type)"
            v-model="subject.operation"
            :label="t(`${area}.fields.operation`)"
            :hint="t(`${area}.hints.operation`)"
            :placeholder="operationExample"
            optional
            mono
            :error="errors[`${prefix}.operation`]"
          />
          <div class="grid gap-3 lg:grid-cols-3">
            <TextField
              v-for="change in fieldChanges"
              :key="change"
              v-model="subject[change]"
              :label="t(`changelog.entry.${change}`)"
              :hint="t(`${area}.hints.fieldLines`)"
              optional
              multiline
              mono
              :error="errors[`${prefix}.${change}`]"
            />
          </div>
        </div>
      </template>
    </Accordion>
  </div>
</template>
