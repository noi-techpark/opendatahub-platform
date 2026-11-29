<script setup lang="ts">
import { Tabs, type TabItem } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { languageValues } from '../../api/catalog.ts'
import type { Language } from '../../api/types.ts'
import type { DetailDraft, Errors } from '../../catalog/forms.ts'
import { languageNames } from '../../catalog/labels.ts'
import TextField from '../form/TextField.vue'

const model = defineModel<DetailDraft>({ required: true })

const props = withDefaults(
  defineProps<{
    errors: Errors
    titleLabel?: string
    descriptionLabel?: string
  }>(),
  { titleLabel: undefined, descriptionLabel: undefined },
)

const { t } = useMessages()
const active = defineModel<Language>('language', { default: 'en' })

function filled(lang: Language) {
  return Boolean(model.value[lang].title.trim())
}

function tabState(lang: Language) {
  if (props.errors[`detail.${lang}.title`])
    return t('backoffice.editor.invalid')
  return filled(lang)
    ? t('backoffice.editor.filled')
    : t('backoffice.editor.empty')
}

const tabs = computed<TabItem[]>(() =>
  languageValues.map((lang) => ({
    value: lang,
    label: languageNames[lang],
    count: tabState(lang),
  })),
)
</script>

<template>
  <Tabs
    v-model="active"
    :tabs="tabs"
    :label="t('backoffice.editor.textLanguage')"
  >
    <template v-for="lang in languageValues" :key="lang" #[lang]>
      <div class="flex flex-col gap-3 pt-4" :lang="lang">
        <TextField
          v-model="model[lang].title"
          :label="`${titleLabel ?? t('backoffice.editor.title')} (${languageNames[lang]})`"
          :optional="lang !== 'en'"
          :error="errors[`detail.${lang}.title`]"
          :hint="
            lang === 'en'
              ? t('backoffice.editor.englishRequired')
              : t('backoffice.editor.leaveEmpty')
          "
        />
        <TextField
          v-model="model[lang].description"
          :label="`${descriptionLabel ?? t('backoffice.editor.description')} (${languageNames[lang]})`"
          optional
          multiline
          :rows="5"
        />
      </div>
    </template>
  </Tabs>
</template>
