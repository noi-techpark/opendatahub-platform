<script setup lang="ts">
import { ChoiceChip, ChoiceChipGroup, FormField } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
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

const options = computed(() => [
  { value: 'none', label: t('console.tokenForm.modeNone') },
  { value: 'all', label: t('console.tokenForm.modeAll') },
  { value: 'some', label: t('console.tokenForm.modeSome') },
])

const body = computed(
  () =>
    ({
      none:
        props.inherited.length > 0
          ? t('console.tokenForm.modeNoneInherited')
          : t('console.tokenForm.modeNoneBody'),
      all: t('console.tokenForm.modeAllBody'),
      some: t('console.tokenForm.modeSomeBody'),
    })[choice.value.mode],
)

function setMode(mode: string | undefined): void {
  if (mode === 'none' || mode === 'all' || mode === 'some') {
    choice.value = { ...choice.value, mode }
  }
}

function toggle(role: string, on: boolean): void {
  const roles = on
    ? [...choice.value.roles, role]
    : choice.value.roles.filter((picked) => picked !== role)
  choice.value = { ...choice.value, roles }
}
</script>

<template>
  <FormField group :label="label" :error="error ?? undefined">
    <p v-if="selectable.length === 0" class="text-body text-ink-muted">
      {{ t('console.tokenForm.noRoles') }}
    </p>
    <div v-else class="flex flex-col gap-3">
      <ChoiceChipGroup
        :label="t('console.tokenForm.modes', { api: label })"
        :options="options"
        :model-value="choice.mode"
        @update:model-value="setMode"
      />
      <p class="text-body-sm text-ink-muted">{{ body }}</p>
      <ul v-if="choice.mode === 'some'" class="flex flex-wrap gap-2">
        <li v-for="role in selectable" :key="role">
          <ChoiceChip
            :selected="choice.roles.includes(role)"
            @update:selected="(on) => toggle(role, on)"
          >
            {{ role }}
          </ChoiceChip>
        </li>
      </ul>
    </div>
    <p v-if="inherited.length > 0" class="text-body-sm text-ink-muted mt-2">
      {{ t('console.tokenForm.inherited', { roles: inherited.join(', ') }) }}
    </p>
  </FormField>
</template>
