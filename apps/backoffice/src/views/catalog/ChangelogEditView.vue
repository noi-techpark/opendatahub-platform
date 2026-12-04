<script setup lang="ts">
import { PageHeader, Panel } from 'opendatahub-vue-design'
import { changelogSubjectTypes, stateOf } from '@opendatahub/catalog-ui'
import {
  ChangelogRow,
  discoveryLinks,
  provideChangelogLinks,
  useSubjectRegistry,
} from '@opendatahub/catalog-ui/vue/changelog'
import { useLocale, useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { catalog } from '../../api/client.ts'
import { errorText } from '../../api/error-text.ts'
import { isNotFound } from '../../api/result.ts'
import type { Language } from '../../api/types.ts'
import { languageNames } from '../../catalog/labels.ts'
import {
  changelogDraft,
  changelogInput,
  previewEntry,
} from '../../changelog/forms.ts'
import { validateChangelog } from '../../changelog/validate.ts'
import ChangelogEntryFields from '../../components/changelog/ChangelogEntryFields.vue'
import ChangelogStatePanel from '../../components/changelog/ChangelogStatePanel.vue'
import ChangelogSubjectsEditor from '../../components/changelog/ChangelogSubjectsEditor.vue'
import ChangelogTextTabs from '../../components/changelog/ChangelogTextTabs.vue'
import ConfirmDelete from '../../components/editor/ConfirmDelete.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import QueryState from '../../components/QueryState.vue'
import {
  useChangelogEntryAdmin,
  useDeleteChangelogEntry,
  useSaveChangelogEntry,
} from '../../composables/use-changelog.ts'
import { useEditor } from '../../composables/use-editor.ts'
import { config } from '../../session.ts'

const { t } = useMessages()
const { current } = useLocale()
const route = useRoute()
const router = useRouter()
const area = 'backoffice.changelog'

// The preview links into discovery, where the entry and its subjects have their pages.
provideChangelogLinks(discoveryLinks(config.appUrls.discovery))

const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const entry = useChangelogEntryAdmin(
  id,
  computed(() => !creating.value),
)
const subjects = useSubjectRegistry(catalog, changelogSubjectTypes, current)
const options = computed(() => subjects.registry.value.options)
const saveEntry = useSaveChangelogEntry()
const deleteEntry = useDeleteChangelogEntry()
const deleteError = ref('')

const editor = useEditor({
  source: computed(() => entry.data.value),
  toDraft: (source) => changelogDraft(source, current.value),
  validate: validateChangelog,
  toInput: changelogInput,
  save: async (draft, body) => {
    await saveEntry.mutateAsync({ id: draft.id, body })
    if (creating.value)
      await router.replace(`/catalog/changelog/${encodeURIComponent(draft.id)}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const textLanguage = ref<Language>('en')
const preview = computed(() =>
  previewEntry(draft.value, options.value, t(`${area}.untitled`)),
)
const draftState = computed(() => stateOf(draft.value, new Date()))

const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : (entry.data.value?.title.en ?? id.value),
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/changelog' },
  { label: title.value },
])
const sections = computed(() => [
  { id: 'entry', label: t(`${area}.sections.entry`) },
  { id: 'text', label: t(`${area}.sections.text`) },
  { id: 'subjects', label: t(`${area}.sections.subjects`) },
  { id: 'preview', label: t(`${area}.sections.preview`) },
])

async function remove() {
  deleteError.value = ''
  try {
    await deleteEntry.mutateAsync(id.value)
    await router.replace('/catalog/changelog')
  } catch (error) {
    deleteError.value = errorText(error, t)
  }
}
</script>

<template>
  <div v-if="!creating && isNotFound(entry.error.value)">
    <PageHeader
      :title="t(`${area}.notFound.title`)"
      :description="t(`${area}.notFound.body`)"
    />
  </div>
  <div v-else-if="!creating && !entry.data.value">
    <QueryState
      :loading="entry.isPending.value"
      :error="entry.error.value"
      @retry="entry.refetch()"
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
      <ChangelogStatePanel
        class="mb-6"
        :stored="entry.data.value?.state"
        :draft="draftState"
        :published-at="draft.publishedAt"
        :dirty="editor.dirty.value"
      />
    </template>
    <EditorSection id="entry" :title="t(`${area}.sections.entry`)">
      <ChangelogEntryFields
        v-model="draft"
        :errors="errors"
        :stored="entry.data.value?.state"
      />
    </EditorSection>
    <EditorSection id="text" :title="t(`${area}.sections.text`)">
      <ChangelogTextTabs
        v-model="draft"
        v-model:language="textLanguage"
        :errors="errors"
      />
    </EditorSection>
    <EditorSection
      id="subjects"
      :title="t(`${area}.sections.subjects`)"
      :description="t(`${area}.hints.subjects`)"
    >
      <ChangelogSubjectsEditor
        v-model="draft.subjects"
        :registry="subjects.registry.value"
        :state="subjects.state.value"
        :errors="errors"
      />
    </EditorSection>
    <EditorSection
      id="preview"
      :title="
        t(`${area}.sections.previewIn`, {
          language: languageNames[textLanguage],
        })
      "
      :description="t(`${area}.hints.preview`)"
    >
      <Panel>
        <ChangelogRow :entry="preview" :lang="textLanguage" open />
      </Panel>
    </EditorSection>
    <template #side>
      <ConfirmDelete
        v-if="!creating"
        :name="draft.title.en || id"
        :pending="deleteEntry.isPending.value"
        :error="deleteError"
        @confirm="remove"
      />
    </template>
  </EditorLayout>
</template>
