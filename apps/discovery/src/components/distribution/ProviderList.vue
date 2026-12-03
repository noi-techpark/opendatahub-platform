<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { SmartLink, Tag, focusRing } from 'opendatahub-vue-design'
import {
  accessRequestFor,
  accessRequestPath,
  type Provider,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{
  providers: Provider[]
  /** Whose request step a closed provider's link leads to. */
  distributionId: string
}>()

// One closed provider is the whole request; with several, a row asks for its own provider's data.
const closedCount = computed(
  () => props.providers.filter((provider) => provider.closed).length,
)
const requestPath = (provider: Provider) =>
  accessRequestPath(
    'distribution',
    props.distributionId,
    closedCount.value > 1 ? provider.name.trim() : undefined,
  )

const { t } = useMessages()
</script>

<template>
  <ul class="grid gap-3 md:grid-cols-2">
    <li
      v-for="provider in providers"
      :key="`${provider.name}/${provider.technicalProvider ?? ''}`"
      class="border-line rounded-control bg-surface flex flex-col gap-1.5 border p-4"
    >
      <span class="font-bold">{{ provider.name }}</span>
      <span
        v-if="provider.technicalProvider"
        class="text-body-sm text-ink-muted"
      >
        {{
          t('discovery.distribution.providerList.technical', {
            name: provider.technicalProvider,
          })
        }}
      </span>
      <span v-if="provider.license" class="text-body-sm">
        {{
          t('discovery.distribution.providerList.license', {
            license: provider.license,
          })
        }}
      </span>
      <span>
        <Tag :tone="provider.closed ? 'warning' : 'success'" class="gap-1">
          <Lock
            v-if="provider.closed"
            class="size-3 shrink-0"
            aria-hidden="true"
          />{{
            provider.closed
              ? t('discovery.distribution.providerList.closed')
              : t('discovery.distribution.providerList.open')
          }}
        </Tag>
      </span>
      <SmartLink
        v-if="accessRequestFor(provider)"
        :href="requestPath(provider)"
        :class="[
          'text-body-sm font-bold underline underline-offset-2',
          focusRing,
        ]"
      >
        {{ t('discovery.access.request') }}
      </SmartLink>
    </li>
  </ul>
</template>
