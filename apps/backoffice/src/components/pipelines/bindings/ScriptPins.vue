<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { ScriptUse } from '../testrun/requests.ts'
import ScriptPinRow from './ScriptPinRow.vue'

const model = defineModel<Record<string, string>>({ required: true })
const props = defineProps<{
  // The scripts the chosen flow revision names.
  scripts: ScriptUse[]
  disabled?: boolean
}>()

const { t } = useMessages()
const named = computed(() => new Set(props.scripts.map((item) => item.name)))
const others = computed(() =>
  Object.keys(model.value)
    .filter((name) => !named.value.has(name))
    .sort(),
)

function note(use: ScriptUse) {
  const steps = use.steps.join(', ')
  return use.pinned === undefined
    ? t('backoffice.pipelines.bindings.pins.runBy', { steps })
    : t('backoffice.pipelines.bindings.pins.runByPinned', {
        steps,
        revision: use.pinned,
      })
}

function pick(name: string, value: string) {
  model.value = { ...model.value, [name]: value }
}
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="script-pins">
    <p v-if="!scripts.length && !others.length" class="text-ink-muted text-sm">
      {{ t('backoffice.pipelines.bindings.pins.none') }}
    </p>
    <ScriptPinRow
      v-for="use in scripts"
      :key="use.name"
      :model-value="model[use.name] ?? ''"
      :script="use.name"
      :note="note(use)"
      :disabled="disabled"
      @update:model-value="pick(use.name, $event)"
    />
    <ScriptPinRow
      v-for="name in others"
      :key="name"
      :model-value="model[name] ?? ''"
      :script="name"
      :note="t('backoffice.pipelines.bindings.pins.stale')"
      :disabled="disabled"
      @update:model-value="pick(name, $event)"
    />
  </div>
</template>
