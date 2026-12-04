<script setup lang="ts">
import { Tabs, type TabItem } from 'opendatahub-vue-design'
import { profileTags, sanitizeProfile } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { languageValues } from '../../api/catalog.ts'
import type { Language } from '../../api/types.ts'
import type { Errors } from '../../catalog/forms.ts'
import { languageNames } from '../../catalog/labels.ts'
import type { ChangelogDraft } from '../../changelog/forms.ts'
import { useRefusalText } from '../../composables/use-refusal-text.ts'
import TextField from '../form/TextField.vue'

const draft = defineModel<ChangelogDraft>({ required: true })
const active = defineModel<Language>('language', { default: 'en' })
const props = defineProps<{ errors: Errors }>()

const { t } = useMessages()
const area = 'backoffice.changelog'
const refusalText = useRefusalText()

const hasError = (lang: Language) =>
  Boolean(props.errors[`title.${lang}`] || props.errors[`body.${lang}`])

const tabs = computed<TabItem[]>(() =>
  languageValues.map((lang) => ({
    value: lang,
    label: languageNames[lang],
    count: hasError(lang)
      ? t('backoffice.editor.invalid')
      : draft.value.title[lang].trim()
        ? t('backoffice.editor.filled')
        : t('backoffice.editor.empty'),
  })),
)

/** What the allowlist refuses in a body, said under the field before the catalog would refuse it. */
const refused = computed(
  () =>
    Object.fromEntries(
      languageValues.map((lang) => {
        const items = sanitizeProfile(draft.value.body[lang]).refused
        return [
          lang,
          items.length
            ? t(`${area}.refused`, { items: items.map(refusalText).join(', ') })
            : '',
        ]
      }),
    ) as Record<Language, string>,
)
</script>

<template>
  <Tabs
    v-model="active"
    :tabs="tabs"
    :label="t('backoffice.editor.textLanguage')"
  >
    <template v-for="lang in languageValues" :key="lang" #[lang]>
      <div class="flex flex-col gap-4 pt-4" :lang="lang">
        <TextField
          v-model="draft.title[lang]"
          :label="t(`${area}.fields.title`, { language: languageNames[lang] })"
          :optional="lang !== 'en'"
          :error="errors[`title.${lang}`]"
          :hint="
            lang === 'en'
              ? t('backoffice.editor.englishRequired')
              : t(`${area}.hints.otherLanguage`)
          "
        />
        <TextField
          v-model="draft.body[lang]"
          :label="t(`${area}.fields.body`, { language: languageNames[lang] })"
          optional
          multiline
          mono
          :rows="8"
          :error="errors[`body.${lang}`]"
          :hint="
            refused[lang] ||
            t(`${area}.hints.body`, { tags: profileTags.join(', ') })
          "
        />
      </div>
    </template>
  </Tabs>
</template>
