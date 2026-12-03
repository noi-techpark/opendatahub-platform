<script setup lang="ts">
import { technicalOf, type DistributionProvider } from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { useLicenseText } from '../../composables/use-license-text.ts'
import ProviderName from '../provider/ProviderName.vue'

defineProps<{ providers: DistributionProvider[] }>()

const { t } = useMessages()
const licenseText = useLicenseText()
</script>

<template>
  <span v-if="!providers.length" class="text-ink-muted">—</span>
  <ul v-else class="flex flex-col gap-2">
    <li v-for="(entry, index) in providers" :key="index" class="leading-tight">
      <ProviderName :provider="entry.provider" class="font-semibold" />
      <I18nT
        v-if="technicalOf(entry)"
        keypath="discovery.dataset.table.via"
        tag="span"
        scope="global"
        class="text-caption text-ink-muted block"
      >
        <template #name>
          <ProviderName :provider="technicalOf(entry)" />
        </template>
      </I18nT>
      <span class="text-caption text-ink-muted block">
        <span class="sr-only"
          >{{ t('discovery.dataset.columns.license') }}: </span
        >{{ licenseText(entry) }}
      </span>
    </li>
  </ul>
</template>
