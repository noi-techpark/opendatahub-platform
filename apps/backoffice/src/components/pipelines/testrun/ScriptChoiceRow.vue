<script setup lang="ts">
import { FormField, Select } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { ScriptDraft } from '../../../composables/use-script-drafts.ts'
import { useRevisions } from '../../../composables/use-engine.ts'
import type { ScriptChoice, ScriptUse } from './requests.ts'

const props = defineProps<{
  script: ScriptUse
  draft?: ScriptDraft
  disabled?: boolean
}>()
const choice = defineModel<ScriptChoice>({ required: true })

const { t } = useMessages()
const history = useRevisions('scripts', () => props.script.name)
const revisions = computed(
  () => history.data.value?.pages.flatMap((page) => page.items) ?? [],
)

const value = computed(() => {
  if (choice.value.kind === 'revision') return `r${choice.value.revision}`
  return choice.value.kind
})

const defaultLabel = computed(() => {
  if (props.script.mixed) return t('backoffice.pipelines.testRun.script.mixed')
  if (props.script.pinned !== undefined)
    return t('backoffice.pipelines.testRun.script.pinned', {
      revision: props.script.pinned,
    })
  return t('backoffice.pipelines.testRun.script.default')
})

const options = computed(() => [
  { value: 'default', label: defaultLabel.value },
  ...(props.draft
    ? [
        {
          value: 'draft',
          label: t('backoffice.pipelines.testRun.script.draft', {
            revision: props.draft.baseRevision,
          }),
        },
      ]
    : []),
  ...revisions.value.map((item) => ({
    value: `r${item.revision}`,
    label: t('backoffice.pipelines.testRun.script.revision', {
      revision: item.revision,
      message: item.message,
    }),
  })),
])

function choose(picked: string | undefined) {
  if (picked === undefined || picked === 'default')
    choice.value = { kind: 'default' }
  else if (picked === 'draft') choice.value = { kind: 'draft' }
  else choice.value = { kind: 'revision', revision: Number(picked.slice(1)) }
}
</script>

<template>
  <div :data-script="script.name">
    <FormField
      :label="script.name"
      :hint="
        t('backoffice.pipelines.testRun.script.usedBy', {
          steps: script.steps.join(', '),
        })
      "
    >
      <template #default="field">
        <Select
          v-bind="field"
          :model-value="value"
          :label="script.name"
          :options="options"
          block
          :disabled="disabled"
          @update:model-value="choose"
        />
      </template>
    </FormField>
  </div>
</template>
