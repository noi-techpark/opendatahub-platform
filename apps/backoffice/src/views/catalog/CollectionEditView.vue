<script setup lang="ts">
import { Alert, Button, EmptyState, Tag } from 'opendatahub-vue-design'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { categoryValues } from '../../api/catalog.ts'
import {
  collectionDraft,
  collectionInput,
  validateCollection,
  type CollectionDraft,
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
import { useSaveCollection } from '../../composables/use-admin.ts'
import { config } from '../../session.ts'
import { useCollection } from '../../composables/use-catalog.ts'
import { useEditor } from '../../composables/use-editor.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const collection = useCollection(
  id,
  computed(() => !creating.value),
)
const saveCollection = useSaveCollection()

const editor = useEditor({
  source: computed(() => collection.data.value),
  toDraft: collectionDraft,
  validate: (draft: CollectionDraft) =>
    validateCollection(draft, creating.value),
  toInput: collectionInput,
  save: async (draft, body) => {
    const saved = await saveCollection.mutateAsync({ id: draft.id, body })
    if (creating.value) await router.replace(`/catalog/collections/${saved.id}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const area = 'backoffice.catalog.collections'
const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'texts', label: t(`${area}.sections.texts`) },
  { id: 'classification', label: t(`${area}.sections.classification`) },
  ...(creating.value
    ? []
    : [{ id: 'datasets', label: t(`${area}.sections.datasets`) }]),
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
    : collection.data.value
      ? localized(collection.data.value.detail, current.value).title
      : id.value,
)
const publicPage = computed(
  () =>
    `${config.appUrls.discovery}/collections/${encodeURIComponent(id.value)}`,
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/collections' },
  { label: title.value },
])
</script>

<template>
  <div v-if="!creating && !collection.data.value">
    <QueryState
      :loading="collection.isPending.value"
      :error="collection.error.value"
      @retry="collection.refetch()"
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
      v-if="!creating && collection.data.value"
      id="datasets"
      :title="t(`${area}.sections.datasets`)"
    >
      <EmptyState v-if="!collection.data.value.datasets.length">
        {{ t(`${area}.noDataset`) }}
      </EmptyState>
      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="item in collection.data.value.datasets"
          :key="item.id"
          class="border-line bg-surface rounded-control flex flex-col gap-2 border p-3 md:flex-row md:items-center"
        >
          <div class="min-w-0 grow">
            <RouterLink
              :to="`/catalog/datasets/${encodeURIComponent(item.id)}`"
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
          :href="`/catalog/datasets/new?collection=${encodeURIComponent(id)}`"
        >
          {{ t(`${area}.addDataset`) }}
        </Button>
      </div>
    </EditorSection>

    <ProjectionPanel v-if="!creating" :collection-id="id" />
  </EditorLayout>
</template>
