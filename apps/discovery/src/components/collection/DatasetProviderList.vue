<script setup lang="ts">
import { type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { useLicenseText } from '../../composables/use-license-text.ts'

defineProps<{ providers: Provider[] }>()

const { t } = useMessages()
const licenseText = useLicenseText()
</script>

<template>
  <span v-if="!providers.length" class="text-ink-muted">—</span>
  <ul v-else class="flex flex-col gap-2">
    <li
      v-for="provider in providers"
      :key="provider.name"
      class="leading-tight"
    >
      <span class="font-semibold">{{ provider.name }}</span>
      <span
        v-if="
          provider.technicalProvider &&
          provider.technicalProvider !== provider.name
        "
        class="text-caption text-ink-muted block"
      >
        {{
          t('discovery.collection.table.via', {
            name: provider.technicalProvider,
          })
        }}
      </span>
      <span class="text-caption text-ink-muted block">
        <span class="sr-only"
          >{{ t('discovery.collection.columns.license') }}: </span
        >{{ licenseText(provider) }}
      </span>
    </li>
  </ul>
</template>
