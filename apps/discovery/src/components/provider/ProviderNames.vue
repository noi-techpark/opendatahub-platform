<script setup lang="ts">
import { providerKey, type ProviderRef } from '@opendatahub/catalog-ui'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import ProviderName from './ProviderName.vue'

const props = defineProps<{
  providers: ProviderRef[]
  /** Whether "Provider not named" closes the list, for data that names no provider. */
  unnamed?: boolean
}>()

const { lang } = useContentLanguage()

type Part =
  | { kind: 'name'; key: string; provider: ProviderRef | undefined }
  | { kind: 'text'; key: string; text: string }

// The list is joined in the interface's language, and each name stays its own link.
const parts = computed<Part[]>(() => {
  const names: (ProviderRef | undefined)[] = [
    ...props.providers,
    ...(props.unnamed ? [undefined] : []),
  ]
  let index = 0
  return new Intl.ListFormat(lang.value, { type: 'conjunction' })
    .formatToParts(names.map((_, position) => String(position)))
    .map((part, position) => {
      if (part.type === 'literal') {
        return { kind: 'text', key: `literal-${position}`, text: part.value }
      }
      const provider = names[index++]
      return {
        kind: 'name',
        key: provider ? providerKey(provider) : 'unnamed',
        provider,
      }
    })
})
</script>

<template>
  <span>
    <template v-for="part in parts" :key="part.key">
      <ProviderName v-if="part.kind === 'name'" :provider="part.provider" />
      <template v-else>{{ part.text }}</template>
    </template>
  </span>
</template>
