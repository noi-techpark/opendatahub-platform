<script setup lang="ts">
import { CodePanel, type CodeTab } from 'opendatahub-vue-design'
import {
  snippetLanguages,
  type PlanText,
  type Recipe,
  type SnippetLanguage,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

const props = defineProps<{
  recipe: Recipe
  /** Turns a text of the plan into the words of the page. */
  text: (entry: PlanText) => string
}>()

/** The language of the code, one for every block of the page. */
const language = defineModel<SnippetLanguage>('language', { required: true })

const { t } = useMessages()
const key = 'discovery.distribution.getData'

const tabs = (): CodeTab[] =>
  snippetLanguages.map(({ id, label, syntax }) => ({
    value: id,
    label,
    language: syntax,
    code: props.recipe.code[id].code,
  }))

function needs(id: SnippetLanguage) {
  const install = props.recipe.code[id].install
  if (!install) return undefined
  return {
    label: t(id === 'curl' ? `${key}.needs` : `${key}.install`),
    value: install,
  }
}

const chip =
  'inline-block max-w-full rounded-control bg-surface-muted px-2 py-0.5 font-mono text-caption [overflow-wrap:anywhere]'
</script>

<template>
  <div class="flex min-w-0 flex-col gap-3" :data-test="`recipe-${recipe.id}`">
    <p class="text-body text-ink-muted">{{ text(recipe.summary) }}</p>
    <CodePanel
      v-model:tab="language"
      :tabs="tabs()"
      :label="`${text(recipe.title)}: ${t(`${key}.languageLabel`)}`"
      :line-numbers="false"
      copy-icon-only
      :copy-label="t(`${key}.copyCode`)"
      :copied-label="t('discovery.distribution.copied')"
      :copy-failed-label="t('discovery.distribution.copyFailed')"
    />
    <dl
      class="text-body-sm flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-6"
    >
      <div class="flex min-w-0 flex-wrap gap-x-2">
        <dt class="font-semibold">{{ t(`${key}.saveAs`) }}</dt>
        <dd :class="chip">{{ recipe.code[language].filename }}</dd>
      </div>
      <div v-if="needs(language)" class="flex min-w-0 flex-wrap gap-x-2">
        <dt class="font-semibold">{{ needs(language)?.label }}</dt>
        <dd :class="chip">{{ needs(language)?.value }}</dd>
      </div>
      <div class="flex min-w-0 flex-wrap gap-x-2">
        <dt class="font-semibold">{{ t(`${key}.run`) }}</dt>
        <dd :class="chip">{{ recipe.code[language].run }}</dd>
      </div>
    </dl>
  </div>
</template>
