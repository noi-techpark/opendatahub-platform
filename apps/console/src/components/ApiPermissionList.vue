<script setup lang="ts">
import { Accordion, type AccordionItem } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { ScopeChoice } from '../tokens/grants.ts'
import ApiPermissionBuilder from './ApiPermissionBuilder.vue'

interface Scope {
  clientId: string
  label: string
  selectable: string[]
  inherited: string[]
}

const props = defineProps<{
  scopes: Scope[]
  choices: Record<string, ScopeChoice>
  /** Client ids of the APIs whose choice the form refused. */
  errors: string[]
}>()
const emit = defineEmits<{
  'update:choice': [clientId: string, choice: ScopeChoice]
}>()

const { t } = useMessages()

function summary(choice: ScopeChoice | undefined): string {
  if (choice?.mode === 'all') return t('console.tokenForm.modeAll')
  if (choice?.mode !== 'some') return t('console.tokenForm.modeNone')
  const count = choice.roles.length
  if (count === 0) return t('console.tokenForm.summaryNoRole')
  return count === 1
    ? t('console.tokenForm.summaryRolesOne')
    : t('console.tokenForm.summaryRolesOther', { count })
}

const items = computed<AccordionItem[]>(() =>
  props.scopes.map((scope) => ({
    value: scope.clientId,
    label: scope.label,
    meta: summary(props.choices[scope.clientId]),
  })),
)

// A lone API has nothing to compare against, so it opens; several start closed to keep the list short.
const open = ref<string[]>(
  props.scopes.length === 1 ? [props.scopes[0]!.clientId] : [],
)

// A refused choice sits inside its item, which must be open for the message to be seen.
watch(
  () => props.errors,
  (errors) => {
    open.value = [...new Set([...open.value, ...errors])]
  },
)
</script>

<template>
  <Accordion v-model="open" type="multiple" :heading-level="3" :items="items">
    <template v-for="scope in scopes" :key="scope.clientId" #[scope.clientId]>
      <ApiPermissionBuilder
        :label="scope.label"
        :selectable="scope.selectable"
        :inherited="scope.inherited"
        :error="
          errors.includes(scope.clientId)
            ? t('console.tokenForm.errors.rolesRequired')
            : null
        "
        :model-value="choices[scope.clientId]!"
        @update:model-value="
          (choice) => emit('update:choice', scope.clientId, choice)
        "
      />
    </template>
  </Accordion>
</template>
