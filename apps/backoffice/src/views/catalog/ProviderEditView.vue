<script setup lang="ts">
import { PageHeader, Panel } from 'opendatahub-vue-design'
import { profileTags, type ProfileRefusal } from '@opendatahub/catalog-ui'
import { profileProse, useProfileHtml } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { errorText } from '../../api/error-text.ts'
import { ApiError, isNotFound } from '../../api/result.ts'
import { languageValues } from '../../api/catalog.ts'
import {
  registryDraft,
  registryInput,
  sameNamedProvider,
  validateRegistry,
  type RegistryDraft,
} from '../../catalog/forms.ts'
import { languageNames } from '../../catalog/labels.ts'
import ConfirmDelete from '../../components/editor/ConfirmDelete.vue'
import EditorLayout from '../../components/editor/EditorLayout.vue'
import EditorSection from '../../components/editor/EditorSection.vue'
import TextField from '../../components/form/TextField.vue'
import QueryState from '../../components/QueryState.vue'
import {
  useDeleteProvider,
  useProvider,
  useSaveProvider,
} from '../../composables/use-admin.ts'
import { useProviders } from '../../composables/use-catalog.ts'
import { useEditor } from '../../composables/use-editor.ts'

const { t } = useMessages()
const route = useRoute()
const router = useRouter()
const area = 'backoffice.catalog.providers'

const creating = computed(() => !route.params.id)
const id = computed(() => String(route.params.id ?? ''))
const provider = useProvider(
  id,
  computed(() => !creating.value),
)
const registry = useProviders()
const saveProvider = useSaveProvider()
const deleteProvider = useDeleteProvider()
const deleteError = ref('')

const editor = useEditor({
  source: computed(() => provider.data.value),
  toDraft: registryDraft,
  validate: (draft: RegistryDraft) =>
    validateRegistry(draft, creating.value, registry.data.value),
  toInput: registryInput,
  save: async (draft, body) => {
    try {
      await saveProvider.mutateAsync({ id: draft.id, body })
    } catch (error) {
      // The catalog keeps provider names unique; its conflict says which provider has the name.
      if (error instanceof ApiError && error.status === 409) {
        errors.value = {
          name: {
            key: 'backoffice.catalog.validation.providerNameTaken',
            values: { detail: error.detail },
          },
        }
      }
      throw error
    }
    if (creating.value)
      await router.replace(`/catalog/providers/${encodeURIComponent(draft.id)}`)
  },
})
const draft = editor.draft
const errors = editor.errors

const preview = ref<HTMLElement | null>(null)
const refused = useProfileHtml(preview, () => draft.value.profile)

function refusalText(refusal: ProfileRefusal) {
  if (refusal.kind === 'comment') return t(`${area}.refusal.comment`)
  if (refusal.kind === 'doctype') return t(`${area}.refusal.doctype`)
  if (refusal.kind === 'unterminated') return t(`${area}.refusal.unterminated`)
  if (refusal.kind === 'tag')
    return t(`${area}.refusal.tag`, { tag: refusal.tag })
  return t(`${area}.refusal.attribute`, {
    tag: refusal.tag,
    attribute: refusal.attribute,
  })
}
const refusedText = computed(() =>
  refused.value.length
    ? t(`${area}.refused`, { items: refused.value.map(refusalText).join(', ') })
    : '',
)

const nameTaken = computed(() =>
  registry.data.value
    ? sameNamedProvider(draft.value, registry.data.value)
    : undefined,
)

const inUse = computed(() => {
  const count = provider.data.value?.distributionCount ?? 0
  return count > 0 ? t(`${area}.inUse`, { count }) : undefined
})

const sections = computed(() => [
  { id: 'identity', label: t(`${area}.sections.identity`) },
  { id: 'description', label: t(`${area}.sections.description`) },
  { id: 'profile', label: t(`${area}.sections.profile`) },
  { id: 'contact', label: t(`${area}.sections.contact`) },
])
const title = computed(() =>
  creating.value
    ? t(`${area}.newTitle`)
    : (provider.data.value?.name ?? id.value),
)
const trail = computed(() => [
  { label: t('backoffice.modules.catalog'), href: '/catalog' },
  { label: t(`${area}.title`), href: '/catalog/providers' },
  { label: title.value },
])

async function remove() {
  deleteError.value = ''
  try {
    await deleteProvider.mutateAsync(id.value)
    await router.replace('/catalog/providers')
  } catch (error) {
    deleteError.value = errorText(error, t)
  }
}
</script>

<template>
  <div v-if="!creating && isNotFound(provider.error.value)">
    <PageHeader
      :title="t(`${area}.notFound.title`)"
      :description="t(`${area}.notFound.body`)"
    />
  </div>
  <div v-else-if="!creating && !provider.data.value">
    <QueryState
      :loading="provider.isPending.value"
      :error="provider.error.value"
      @retry="provider.refetch()"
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
        :hint="t(`${area}.hints.id`)"
      />
      <TextField
        v-model="draft.name"
        :label="t(`${area}.fields.name`)"
        required
        :error="errors.name"
        :hint="
          nameTaken
            ? t(`${area}.nameTaken`, { id: nameTaken.id })
            : t(`${area}.hints.name`)
        "
      />
    </EditorSection>
    <EditorSection
      id="description"
      :title="t(`${area}.sections.description`)"
      :description="t(`${area}.hints.description`)"
    >
      <TextField
        v-for="lang in languageValues"
        :key="lang"
        v-model="draft.description[lang]"
        :lang="lang"
        :label="
          t(`${area}.fields.description`, { language: languageNames[lang] })
        "
        optional
        multiline
        :error="errors[`description.${lang}`]"
      />
    </EditorSection>
    <EditorSection id="profile" :title="t(`${area}.sections.profile`)">
      <TextField
        v-model="draft.profile"
        :label="t(`${area}.fields.profile`)"
        optional
        multiline
        mono
        :rows="10"
        :error="errors.profile"
        :hint="t(`${area}.hints.profile`, { tags: profileTags.join(', ') })"
      />
      <Panel :title="t(`${area}.preview`)">
        <p v-if="!draft.profile.trim()" class="text-body-sm text-ink-muted">
          {{ t(`${area}.previewEmpty`) }}
        </p>
        <div
          v-show="draft.profile.trim()"
          ref="preview"
          :class="profileProse"
        />
        <p
          v-if="refusedText"
          class="text-body-sm text-ink-muted mt-3 break-words"
          role="status"
        >
          {{ refusedText }}
        </p>
      </Panel>
    </EditorSection>
    <EditorSection id="contact" :title="t(`${area}.sections.contact`)">
      <TextField
        v-model="draft.website"
        :label="t(`${area}.fields.website`)"
        type="url"
        optional
        mono
        :error="errors.website"
        :hint="t(`${area}.hints.website`)"
      />
      <TextField
        v-model="draft.email"
        :label="t(`${area}.fields.email`)"
        type="email"
        optional
        :error="errors.email"
        :hint="t(`${area}.hints.email`)"
      />
    </EditorSection>
    <template #side>
      <ConfirmDelete
        v-if="!creating"
        :name="draft.name || id"
        :pending="deleteProvider.isPending.value"
        :error="deleteError"
        :blocked="inUse"
        @confirm="remove"
      />
    </template>
  </EditorLayout>
</template>
