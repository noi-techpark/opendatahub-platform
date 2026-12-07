<script setup lang="ts">
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dataServiceAuthenticationValues } from '../../api/catalog.ts'
import { errorText } from '../../api/error-text.ts'
import {
  dataServiceDraft,
  dataServiceInput,
  validateDataService,
  type DataServiceDraft,
} from '../../catalog/forms.ts'
import { localized } from '../../catalog/text.ts'
import ConfirmDelete from '../../components/editor/ConfirmDelete.vue'
import DetailEditor from '../../components/editor/DetailEditor.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import SelectField from '../../components/form/SelectField.vue'
import TextField from '../../components/form/TextField.vue'
import QueryState from '../../components/QueryState.vue'
import {
  useDataService,
  useDeleteDataService,
  useSaveDataService,
} from '../../composables/use-admin.ts'
import { useEditor } from '../../composables/use-editor.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const area = 'backoffice.catalog.dataServices'

const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const service = useDataService(
  id,
  computed(() => !creating.value),
)
const saveService = useSaveDataService()
const deleteService = useDeleteDataService()
const deleteError = ref('')

const editor = useEditor({
  source: computed(() => service.data.value),
  toDraft: dataServiceDraft,
  validate: (draft: DataServiceDraft) =>
    validateDataService(draft, creating.value),
  toInput: dataServiceInput,
  save: async (draft, body) => {
    await saveService.mutateAsync({ id: draft.id, body })
    await service.refetch()
    if (creating.value)
      await router.replace(`/catalog/data-services/${draft.id}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'texts', label: t(`${area}.sections.texts`) },
  { id: 'endpoint', label: t(`${area}.sections.endpoint`) },
  { id: 'access', label: t(`${area}.sections.access`) },
])
const authenticationOptions = computed(() =>
  dataServiceAuthenticationValues.map((value) => ({
    value,
    label: t(`${area}.authentication.${value}`),
  })),
)
const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : service.data.value
      ? localized(service.data.value.detail, current.value).title
      : id.value,
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/data-services' },
  { label: title.value },
])

async function remove() {
  deleteError.value = ''
  try {
    await deleteService.mutateAsync(id.value)
    await router.replace('/catalog/data-services')
  } catch (error) {
    deleteError.value = errorText(error, t)
  }
}
</script>

<template>
  <div v-if="!creating && !service.data.value">
    <QueryState
      :loading="service.isPending.value"
      :error="service.error.value"
      @retry="service.refetch()"
    />
  </div>
  <EditorLayout
    v-else
    :title="title"
    :trail="trail"
    :sections="sections"
    :saving="editor.saving.value"
    :dirty="editor.dirty.value"
    :saved="editor.saved.value"
    :error="editor.failure.value"
    @save="editor.save"
    @discard="editor.reset"
  >
    <EditorSection id="identity" :title="t(`${area}.sections.identity`)">
      <TextField
        v-model="draft.id"
        :label="t(`${area}.fields.id`)"
        mono
        :readonly="!creating"
        :error="errors.id"
      />
    </EditorSection>
    <EditorSection id="texts" :title="t(`${area}.sections.texts`)">
      <DetailEditor v-model="draft.detail" :errors="errors" />
    </EditorSection>
    <EditorSection id="endpoint" :title="t(`${area}.sections.endpoint`)">
      <TextField
        v-model="draft.endpointURL"
        :label="t(`${area}.fields.endpointURL`)"
        type="url"
        mono
        :error="errors.endpointURL"
        :hint="t(`${area}.hints.endpointURL`)"
      />
      <TextField
        v-model="draft.endpointDescription"
        :label="t(`${area}.fields.endpointDescription`)"
        type="url"
        mono
        optional
        :error="errors.endpointDescription"
        :hint="t(`${area}.hints.endpointDescription`)"
      />
      <TextField
        v-model="draft.documentation"
        :label="t(`${area}.fields.documentation`)"
        type="url"
        mono
        optional
        :error="errors.documentation"
        :hint="t(`${area}.hints.documentation`)"
      />
      <TextField
        v-model="draft.servesCollections"
        :label="t(`${area}.fields.servesCollections`)"
        multiline
        mono
        optional
        :error="errors.servesCollections"
        :hint="t(`${area}.hints.servesCollections`)"
      />
    </EditorSection>
    <EditorSection
      id="access"
      :title="t(`${area}.sections.access`)"
      :description="t(`${area}.hints.access`)"
    >
      <SelectField
        v-model="draft.authentication"
        :label="t(`${area}.fields.authentication`)"
        :options="authenticationOptions"
        :hint="t(`${area}.hints.authentication`)"
      />
      <TextField
        v-model="draft.maxPageSize"
        :label="t(`${area}.fields.maxPageSize`)"
        mono
        optional
        :error="errors.maxPageSize"
        :hint="t(`${area}.hints.maxPageSize`)"
      />
    </EditorSection>
    <template #side>
      <ConfirmDelete
        v-if="!creating"
        :name="id"
        :pending="deleteService.isPending.value"
        :error="deleteError"
        @confirm="remove"
      />
    </template>
  </EditorLayout>
</template>
