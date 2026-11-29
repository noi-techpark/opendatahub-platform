<script setup lang="ts">
import { Alert, Button, EmptyState, Tag } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { categoryValues } from '../../api/catalog.ts'
import {
  datasetDraft,
  datasetInput,
  validateDataset,
  type DatasetDraft,
} from '../../catalog/forms.ts'
import {
  categoryKeys,
  healthKeys,
  lifecycleKeys,
  lifecycleTones,
  natureKeys,
  natureTones,
  standardKeys,
} from '../../catalog/labels.ts'
import { labelIn, localized } from '../../catalog/text.ts'
import CheckboxGroup from '../../components/form/CheckboxGroup.vue'
import TextField from '../../components/form/TextField.vue'
import DetailEditor from '../../components/editor/DetailEditor.vue'
import ProjectionPanel from '../../components/catalog/ProjectionPanel.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import QueryState from '../../components/QueryState.vue'
import { useSaveDataset } from '../../composables/use-admin.ts'
import { config } from '../../session.ts'
import { useDataset } from '../../composables/use-catalog.ts'
import { useEditor } from '../../composables/use-editor.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const dataset = useDataset(
  id,
  computed(() => !creating.value),
)
const saveDataset = useSaveDataset()

const editor = useEditor({
  source: computed(() => dataset.data.value),
  toDraft: datasetDraft,
  validate: (draft: DatasetDraft) => validateDataset(draft, creating.value),
  toInput: datasetInput,
  save: async (draft, body) => {
    const saved = await saveDataset.mutateAsync({ id: draft.id, body })
    if (creating.value) await router.replace(`/catalog/datasets/${saved.id}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const area = 'backoffice.catalog.datasets'
const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'texts', label: t(`${area}.sections.texts`) },
  { id: 'classification', label: t(`${area}.sections.classification`) },
  ...(creating.value
    ? []
    : [{ id: 'distributions', label: t(`${area}.sections.distributions`) }]),
  ...(!creating.value
    ? [
        {
          id: 'projection',
          label: t('backoffice.pipelines.panels.sections.projection'),
        },
      ]
    : []),
])
const categoryOptions = computed(() =>
  categoryValues.map((value) => ({ value, label: t(categoryKeys[value]) })),
)
const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : dataset.data.value
      ? localized(dataset.data.value.detail, current.value).title
      : id.value,
)
const publicPage = computed(
  () => `${config.appUrls.discovery}/datasets/${encodeURIComponent(id.value)}`,
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/datasets' },
  { label: title.value },
])
</script>

<template>
  <div v-if="!creating && !dataset.data.value">
    <QueryState
      :loading="dataset.isPending.value"
      :error="dataset.error.value"
      @retry="dataset.refetch()"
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
      <TextField
        v-model="draft.id"
        :label="t(`${area}.fields.id`)"
        mono
        :readonly="!creating"
        :error="errors.id"
        :hint="t(`${area}.hints.id`)"
      />
      <TextField
        v-model="draft.aliases"
        :label="t(`${area}.fields.aliases`)"
        multiline
        mono
        optional
        :hint="t(`${area}.hints.aliases`)"
      />
    </EditorSection>

    <EditorSection
      id="texts"
      :title="t(`${area}.sections.texts`)"
      :description="t(`${area}.hints.texts`)"
    >
      <DetailEditor v-model="draft.detail" :errors="errors" />
    </EditorSection>

    <EditorSection
      id="classification"
      :title="t(`${area}.sections.classification`)"
    >
      <CheckboxGroup
        v-model="draft.categories"
        :legend="t(`${area}.fields.categories`)"
        :options="categoryOptions"
        :error="errors.categories"
        :hint="t(`${area}.hints.categories`)"
      />
      <TextField
        v-model="draft.tags"
        :label="t(`${area}.fields.tags`)"
        multiline
        mono
        optional
        :error="errors.tags"
        :hint="t(`${area}.hints.tags`)"
      />
    </EditorSection>

    <EditorSection
      v-if="!creating && dataset.data.value"
      id="distributions"
      :title="t(`${area}.sections.distributions`)"
    >
      <EmptyState v-if="!dataset.data.value.distributions.length">
        {{ t(`${area}.noDistribution`) }}
      </EmptyState>
      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="item in dataset.data.value.distributions"
          :key="item.id"
          class="border-line bg-surface rounded-control flex flex-col gap-2 border p-3 md:flex-row md:items-center"
        >
          <div class="min-w-0 grow">
            <RouterLink
              :to="`/catalog/distributions/${encodeURIComponent(item.id)}`"
              class="font-semibold underline"
            >
              {{ labelIn(item.title, current) }}
            </RouterLink>
            <p class="text-caption text-ink-muted font-mono">{{ item.id }}</p>
          </div>
          <div class="flex flex-wrap gap-1">
            <Tag tone="dark">{{ t(standardKeys[item.standard.name]) }}</Tag>
            <Tag :tone="natureTones[item.nature]">{{
              t(natureKeys[item.nature])
            }}</Tag>
            <Tag :tone="lifecycleTones[item.lifecycle]">
              {{ t(lifecycleKeys[item.lifecycle]) }}
            </Tag>
            <Tag tone="outline">{{ t(healthKeys[item.health]) }}</Tag>
          </div>
        </li>
      </ul>
      <div>
        <Button
          size="sm"
          :href="`/catalog/distributions/new?dataset=${encodeURIComponent(id)}`"
        >
          {{ t(`${area}.addDistribution`) }}
        </Button>
      </div>
    </EditorSection>

    <ProjectionPanel v-if="!creating" :dataset-id="id" />
  </EditorLayout>
</template>
