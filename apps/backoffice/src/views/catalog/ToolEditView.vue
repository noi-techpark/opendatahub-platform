<script setup lang="ts">
import { Alert, PageHeader } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { errorText } from '../../api/error-text.ts'
import { natureValues, standardNameValues } from '../../api/catalog.ts'
import {
  toolDraft,
  toolInput,
  validateTool,
  type ToolDraft,
} from '../../catalog/forms.ts'
import { natureKeys, standardKeys } from '../../catalog/labels.ts'
import { localized } from '../../catalog/text.ts'
import { areaToolUrl, recordToolUrl, toolUrl } from '../../catalog/tools.ts'
import ConfirmDelete from '../../components/editor/ConfirmDelete.vue'
import DetailEditor from '../../components/editor/DetailEditor.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import CheckboxGroup from '../../components/form/CheckboxGroup.vue'
import TextField from '../../components/form/TextField.vue'
import QueryState from '../../components/QueryState.vue'
import { useDeleteTool, useSaveTool } from '../../composables/use-admin.ts'
import { useTools } from '../../composables/use-catalog.ts'
import { useEditor } from '../../composables/use-editor.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const area = 'backoffice.catalog.tools'

const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const tools = useTools()
const tool = computed(() =>
  tools.data.value?.find((entry) => entry.id === id.value),
)
const saveTool = useSaveTool()
const deleteTool = useDeleteTool()
const deleteError = ref('')

const editor = useEditor({
  source: tool,
  toDraft: toolDraft,
  validate: (draft: ToolDraft) => validateTool(draft, creating.value),
  toInput: toolInput,
  save: async (draft, body) => {
    await saveTool.mutateAsync({ id: draft.id, body })
    if (creating.value) await router.replace(`/catalog/tools/${draft.id}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const standardOptions = computed(() =>
  standardNameValues.map((value) => ({ value, label: t(standardKeys[value]) })),
)
const natureOptions = computed(() =>
  natureValues.map((value) => ({ value, label: t(natureKeys[value]) })),
)

const sampleDistribution = {
  id: 'parking-stations.bolzano.inventory',
  datasetId: 'parking-stations',
  accessURL:
    'https://mobility.api.opendatahub.com/v2/flat/ParkingStation?where=sorigin.eq.FAMAS',
  standard: { name: 'opendatahub-timeseries' },
  nature: 'static',
} as const
const sampleRecord = {
  id: 'parking-stations.inventory',
  datasetId: 'parking-stations',
}

const example = computed(() => {
  if (errors.value.urlTemplate || !draft.value.urlTemplate) return ''
  return toolUrl(draft.value.urlTemplate, sampleDistribution)
})
const recordExample = computed(() => {
  const template = draft.value.recordUrlTemplate
  if (errors.value.recordUrlTemplate || !template) return ''
  return recordToolUrl(template, sampleRecord, 'a b/1')
})
const areaExample = computed(() => {
  const template = draft.value.areaUrlTemplate
  if (errors.value.areaUrlTemplate || !template) return ''
  return areaToolUrl(template, sampleRecord, [11.3, 46.4, 11.4, 46.5])
})

const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'texts', label: t(`${area}.sections.texts`) },
  { id: 'link', label: t(`${area}.sections.link`) },
  { id: 'applies', label: t(`${area}.sections.applies`) },
])
const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : tool.value
      ? localized(tool.value.detail, current.value).title
      : id.value,
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/tools' },
  { label: title.value },
])

async function remove() {
  deleteError.value = ''
  try {
    await deleteTool.mutateAsync(id.value)
    await router.replace('/catalog/tools')
  } catch (error) {
    deleteError.value = errorText(error, t)
  }
}

const recordPlaceholders = '{distributionId}, {datasetId}, {recordId}'
const areaPlaceholders = '{distributionId}, {datasetId}, {bbox}, {shape}'
</script>

<template>
  <div v-if="!creating && !tool && tools.isPending.value">
    <QueryState
      :loading="tools.isPending.value"
      :error="tools.error.value"
      @retry="tools.refetch()"
    />
  </div>
  <div v-else-if="!creating && !tool">
    <PageHeader
      :title="t(`${area}.notFound.title`)"
      :description="t(`${area}.notFound.body`)"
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
    <EditorSection
      id="texts"
      :title="t(`${area}.sections.texts`)"
      :description="t(`${area}.hints.texts`)"
    >
      <DetailEditor
        v-model="draft.detail"
        :errors="errors"
        :title-label="t(`${area}.fields.label`)"
        :description-label="t(`${area}.fields.tooltip`)"
      />
    </EditorSection>
    <EditorSection id="link" :title="t(`${area}.sections.link`)">
      <TextField
        v-model="draft.icon"
        :label="t(`${area}.fields.icon`)"
        type="url"
        mono
        :error="errors.icon"
        :hint="t(`${area}.hints.icon`)"
      />
      <TextField
        v-model="draft.urlTemplate"
        :label="t(`${area}.fields.urlTemplate`)"
        mono
        :error="errors.urlTemplate"
        :hint="
          t(`${area}.hints.urlTemplate`, {
            encoded: '{distributionId}, {datasetId}, {accessURL}',
            path: '{accessPath}',
          })
        "
      />
      <Alert v-if="example" tone="info">
        {{ t(`${area}.example`) }}
        <span class="text-caption break-all font-mono">{{ example }}</span>
      </Alert>
      <TextField
        v-model="draft.recordUrlTemplate"
        :label="t(`${area}.fields.recordUrlTemplate`)"
        mono
        optional
        :error="errors.recordUrlTemplate"
        :hint="
          t(`${area}.hints.recordUrlTemplate`, {
            placeholders: recordPlaceholders,
            record: '{recordId}',
          })
        "
      />
      <Alert v-if="recordExample" tone="info">
        {{ t(`${area}.example`) }}
        <span class="text-caption break-all font-mono">{{
          recordExample
        }}</span>
      </Alert>
      <TextField
        v-model="draft.areaUrlTemplate"
        :label="t(`${area}.fields.areaUrlTemplate`)"
        mono
        optional
        :error="errors.areaUrlTemplate"
        :hint="
          t(`${area}.hints.areaUrlTemplate`, {
            placeholders: areaPlaceholders,
            bbox: '{bbox}',
            shape: '{shape}',
          })
        "
      />
      <Alert v-if="areaExample" tone="info">
        {{ t(`${area}.example`) }}
        <span class="text-caption break-all font-mono">{{ areaExample }}</span>
      </Alert>
    </EditorSection>
    <EditorSection
      id="applies"
      :title="t(`${area}.sections.applies`)"
      :description="t(`${area}.hints.applies`)"
    >
      <CheckboxGroup
        v-model="draft.standards"
        :legend="t(`${area}.fields.standards`)"
        optional
        :options="standardOptions"
      />
      <CheckboxGroup
        v-model="draft.natures"
        :legend="t(`${area}.fields.natures`)"
        optional
        :options="natureOptions"
      />
      <TextField
        v-model="draft.entities"
        :label="t(`${area}.fields.entities`)"
        multiline
        mono
        optional
        :error="errors.entities"
        :hint="t(`${area}.hints.entities`)"
      />
    </EditorSection>
    <template #side>
      <ConfirmDelete
        v-if="!creating"
        :name="id"
        :pending="deleteTool.isPending.value"
        :error="deleteError"
        @confirm="remove"
      />
    </template>
  </EditorLayout>
</template>
