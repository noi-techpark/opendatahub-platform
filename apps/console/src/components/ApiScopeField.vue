<script setup lang="ts">
import { Checkbox, ChoiceCard, FormField } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import type { ScopeChoice } from '../tokens/grants.ts'

const props = defineProps<{
  clientId: string
  label: string
  selectable: string[]
  inherited: string[]
  error: string | null
}>()
const choice = defineModel<ScopeChoice>({ required: true })

const { t } = useMessages()

const modes = [
  { value: 'none', title: 'console.tokenForm.modeNone' },
  { value: 'all', title: 'console.tokenForm.modeAll' },
  { value: 'some', title: 'console.tokenForm.modeSome' },
] as const

const modeBody = {
  none: 'console.tokenForm.modeNoneBody',
  all: 'console.tokenForm.modeAllBody',
  some: 'console.tokenForm.modeSomeBody',
} as const

function toggle(role: string, checked: boolean): void {
  const roles = checked
    ? [...choice.value.roles, role]
    : choice.value.roles.filter((picked) => picked !== role)
  choice.value = { ...choice.value, roles }
}

function setMode(mode: string | undefined): void {
  if (mode === 'none' || mode === 'all' || mode === 'some') {
    choice.value = { ...choice.value, mode }
  }
}
</script>

<template>
  <FormField group :label="label" :error="error ?? undefined">
    <p v-if="selectable.length === 0" class="text-body text-ink-muted">
      {{ t('console.tokenForm.noRoles') }}
    </p>
    <div v-else class="flex flex-col gap-3">
      <div class="grid gap-2 sm:grid-cols-3">
        <ChoiceCard
          v-for="mode in modes"
          :key="mode.value"
          compact
          :name="`mode-${props.clientId}`"
          :value="mode.value"
          :title="t(mode.title)"
          :model-value="choice.mode"
          @update:model-value="setMode"
        />
      </div>
      <p class="text-body-sm text-ink-muted">{{ t(modeBody[choice.mode]) }}</p>
      <ul v-if="choice.mode === 'some'" class="flex flex-col gap-2 pl-2">
        <li v-for="role in selectable" :key="role">
          <Checkbox
            :label="role"
            :model-value="choice.roles.includes(role)"
            @update:model-value="(checked) => toggle(role, checked)"
          />
        </li>
      </ul>
    </div>
    <p v-if="inherited.length > 0" class="text-body-sm text-ink-muted mt-2">
      {{ t('console.tokenForm.inherited', { roles: inherited.join(', ') }) }}
    </p>
  </FormField>
</template>
