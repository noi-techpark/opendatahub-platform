<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { Tag } from 'opendatahub-vue-design'
import { licenseOf, noLicense, type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { useLabels } from '../../composables/use-labels.ts'

defineProps<{ providers: Provider[] }>()

const { t } = useMessages()
const labels = useLabels()
</script>

<template>
  <span v-if="!providers.length" class="text-ink-muted">—</span>
  <ul v-else class="flex flex-col gap-2">
    <li
      v-for="provider in providers"
      :key="provider.name"
      class="leading-tight"
    >
      <div class="flex items-baseline justify-between gap-3">
        <span class="inline-flex min-w-0 items-center gap-1.5 font-semibold">
          {{ provider.name }}
          <Lock
            v-if="provider.closed"
            class="text-ink-muted size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span v-if="provider.closed" class="sr-only">
            {{ t('discovery.dataset.table.closed') }}
          </span>
        </span>
        <Tag
          v-if="licenseOf(provider) === noLicense"
          tone="warning"
          class="shrink-0"
        >
          {{ labels.license(noLicense) }}
        </Tag>
        <span v-else class="text-body-sm shrink-0 font-mono">
          <span class="sr-only"
            >{{ t('discovery.dataset.columns.license') }} </span>{{
            provider.license
          }}
        </span>
      </div>
      <span
        v-if="
          provider.technicalProvider &&
          provider.technicalProvider !== provider.name
        "
        class="text-caption text-ink-muted block"
      >
        {{
          t('discovery.dataset.table.via', { name: provider.technicalProvider })
        }}
      </span>
    </li>
  </ul>
</template>
