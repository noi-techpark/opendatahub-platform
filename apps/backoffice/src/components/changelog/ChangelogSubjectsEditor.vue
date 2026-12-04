<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { Button, InlineNotice } from 'opendatahub-vue-design'
import type { SubjectRegistry } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { errorMessage } from '../../catalog/form-error.ts'
import type { Errors } from '../../catalog/forms.ts'
import { blankSubject, type SubjectDraft } from '../../changelog/forms.ts'
import { limits } from '../../changelog/validate.ts'
import ChangelogSubjectRow from './ChangelogSubjectRow.vue'

const subjects = defineModel<SubjectDraft[]>({ required: true })
defineProps<{
  registry: SubjectRegistry
  state: 'loading' | 'ready' | 'error'
  errors: Errors
}>()

const { t } = useMessages()
const area = 'backoffice.changelog'
function remove(key: string) {
  subjects.value = subjects.value.filter((subject) => subject.key !== key)
}
</script>

<template>
  <InlineNotice v-if="state === 'error'" tone="sunken">
    {{ t(`${area}.registryFailed`) }}
  </InlineNotice>
  <p v-if="!subjects.length" class="text-body-sm text-ink-muted">
    {{ t(`${area}.noSubjects`) }}
  </p>
  <ChangelogSubjectRow
    v-for="(subject, index) in subjects"
    :key="subject.key"
    v-model="subjects[index]!"
    :index="index"
    :registry="registry"
    :loaded="state !== 'loading'"
    :errors="errors"
    @remove="remove(subject.key)"
  />
  <p v-if="errors.subjects" class="text-body-sm text-danger" role="alert">
    {{ errorMessage(errors.subjects, t) }}
  </p>
  <div>
    <Button
      size="sm"
      :disabled="subjects.length >= limits.subjects"
      @click="subjects = [...subjects, blankSubject()]"
    >
      <template #leading><Plus class="size-4" aria-hidden="true" /></template>
      {{ t(`${area}.addSubject`) }}
    </Button>
  </div>
</template>
