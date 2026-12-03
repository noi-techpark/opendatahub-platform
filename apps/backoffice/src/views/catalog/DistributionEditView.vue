<script setup lang="ts">
import { Alert } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { distributionNewUrl } from './distribution-edit.url.ts'
import {
  lifecycleValues,
  natureValues,
  standardNameValues,
} from '../../api/catalog.ts'
import {
  distributionDraft,
  distributionInput,
  validateDistribution,
  type DistributionDraft,
} from '../../catalog/forms.ts'
import {
  lifecycleKeys,
  natureKeys,
  standardKeys,
} from '../../catalog/labels.ts'
import { localized } from '../../catalog/text.ts'
import PipelinePanel from '../../components/catalog/PipelinePanel.vue'
import ProbesPanel from '../../components/catalog/ProbesPanel.vue'
import DetailEditor from '../../components/editor/DetailEditor.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import ProvidersEditor from '../../components/editor/ProvidersEditor.vue'
import DistributionFlowsPanel from '../../components/pipelines/bindings/DistributionFlowsPanel.vue'
import SelectField from '../../components/form/SelectField.vue'
import TextField from '../../components/form/TextField.vue'
import QueryState from '../../components/QueryState.vue'
import { useSaveDistribution } from '../../composables/use-admin.ts'
import {
  useDataServices,
  useDistribution,
  useProviders,
} from '../../composables/use-catalog.ts'
import { useEditor } from '../../composables/use-editor.ts'
import { useRoles } from '../../composables/use-roles.ts'
import { config } from '../../session.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const area = 'backoffice.catalog.distributions'

const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const distribution = useDistribution(
  id,
  computed(() => !creating.value),
)
const services = useDataServices()
const registry = useProviders()
const saveDistribution = useSaveDistribution()
const { can } = useRoles()
const showPipelines = computed(() => !creating.value && can('pipeline-viewer'))
const initialDataset = distributionNewUrl.read(route.query).dataset

const editor = useEditor({
  source: computed(() => distribution.data.value),
  toDraft: (source) => distributionDraft(source, initialDataset),
  validate: (draft: DistributionDraft) =>
    validateDistribution(draft, creating.value, registry.data.value),
  toInput: distributionInput,
  save: async (draft, body) => {
    const saved = await saveDistribution.mutateAsync({ id: draft.id, body })
    if (creating.value)
      await router.replace(`/catalog/distributions/${saved.id}`)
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
const lifecycleOptions = computed(() =>
  lifecycleValues.map((value) => ({ value, label: t(lifecycleKeys[value]) })),
)
const serviceOptions = computed(() => [
  { value: '', label: t(`${area}.noService`) },
  ...(services.data.value ?? []).map((service) => ({
    value: service.id,
    label: localized(service.detail, current.value).title,
  })),
])

const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'texts', label: t(`${area}.sections.texts`) },
  { id: 'providers', label: t(`${area}.sections.providers`) },
  { id: 'format', label: t(`${area}.sections.format`) },
  { id: 'access', label: t(`${area}.sections.access`) },
  ...(showPipelines.value
    ? [
        {
          id: 'engine-flows',
          label: t('backoffice.pipelines.panels.sections.flows'),
        },
        {
          id: 'enhancements',
          label: t('backoffice.pipelines.panels.sections.enhancements'),
        },
        {
          id: 'probes',
          label: t('backoffice.pipelines.panels.sections.probes'),
        },
      ]
    : []),
])
const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : distribution.data.value
      ? localized(distribution.data.value.detail, current.value).title
      : id.value,
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/distributions' },
  { label: title.value },
])
const publicPage = computed(
  () =>
    `${config.appUrls.discovery}/distributions/${encodeURIComponent(id.value)}`,
)
</script>

<template>
  <div v-if="!creating && !distribution.data.value">
    <QueryState
      :loading="distribution.isPending.value"
      :error="distribution.error.value"
      @retry="distribution.refetch()"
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
    <template #intro>
      <Alert tone="info" class="mb-6">
        {{ t(`${area}.intro`) }}
        <a v-if="!creating" :href="publicPage" class="ml-1 underline">
          {{ t('backoffice.catalog.openPublicPage') }}
        </a>
      </Alert>
    </template>

    <EditorSection id="identity" :title="t(`${area}.sections.identity`)">
      <div class="grid gap-4 md:grid-cols-2">
        <TextField
          v-model="draft.datasetId"
          :label="t(`${area}.fields.dataset`)"
          mono
          :readonly="!creating"
          :error="errors.datasetId"
        />
        <TextField
          v-model="draft.id"
          :label="t(`${area}.fields.id`)"
          mono
          :readonly="!creating"
          :error="errors.id"
          :hint="t(`${area}.hints.id`)"
        />
      </div>
    </EditorSection>

    <EditorSection id="texts" :title="t(`${area}.sections.texts`)">
      <DetailEditor v-model="draft.detail" :errors="errors" />
    </EditorSection>

    <EditorSection
      id="providers"
      :title="t(`${area}.sections.providers`)"
      :description="t(`${area}.hints.providers`)"
    >
      <ProvidersEditor
        v-model="draft.providers"
        :errors="errors"
        :registry="registry.data.value"
        :registry-error="registry.error.value"
        @retry-registry="registry.refetch()"
      />
    </EditorSection>

    <EditorSection id="format" :title="t(`${area}.sections.format`)">
      <div class="grid gap-4 md:grid-cols-3">
        <SelectField
          v-model="draft.standardName"
          :label="t(`${area}.fields.standard`)"
          :options="standardOptions"
        />
        <TextField
          v-model="draft.standardVersion"
          :label="t(`${area}.fields.version`)"
          mono
          optional
        />
        <TextField
          v-model="draft.standardEntity"
          :label="t(`${area}.fields.entity`)"
          mono
          optional
          :hint="t(`${area}.hints.entity`)"
        />
        <TextField
          v-model="draft.mediaType"
          :label="t(`${area}.fields.mediaType`)"
          mono
          :error="errors.mediaType"
        />
        <SelectField
          v-model="draft.nature"
          :label="t(`${area}.fields.nature`)"
          :options="natureOptions"
        />
        <SelectField
          v-model="draft.lifecycle"
          :label="t(`${area}.fields.lifecycle`)"
          :options="lifecycleOptions"
        />
      </div>
    </EditorSection>

    <EditorSection id="access" :title="t(`${area}.sections.access`)">
      <TextField
        v-model="draft.accessURL"
        :label="t(`${area}.fields.accessURL`)"
        type="url"
        mono
        :error="errors.accessURL"
        :hint="t(`${area}.hints.accessURL`)"
      />
      <SelectField
        v-model="draft.accessService"
        :label="t(`${area}.fields.servedBy`)"
        :options="serviceOptions"
        optional
      />
    </EditorSection>

    <template v-if="showPipelines">
      <DistributionFlowsPanel :distribution-id="id" />
      <PipelinePanel
        v-if="distribution.data.value"
        :distribution="distribution.data.value"
      />
      <ProbesPanel :distribution-id="id" />
    </template>
  </EditorLayout>
</template>
