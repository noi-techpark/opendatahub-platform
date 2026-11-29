<script setup lang="ts">
import { SmartLink, Tag, focusRing } from 'opendatahub-vue-design'
import { accessRequestFor, type Provider } from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'

defineProps<{ providers: Provider[] }>()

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
        <Tag :tone="provider.closed ? 'warning' : 'success'">
          {{
            provider.closed
              ? t('discovery.distribution.providerList.closed')
              : t('discovery.distribution.providerList.open')
          }}
        </Tag>
      </span>
      <SmartLink
        v-if="accessRequestFor(provider)"
        :href="accessRequestFor(provider)!.href"
        :class="[
          'text-body-sm font-bold underline underline-offset-2',
          focusRing,
        ]"
      >
        {{
          t('discovery.distribution.providerList.ask', {
            target: accessRequestFor(provider)!.target,
          })
        }}
      </SmartLink>
    </li>
  </ul>
</template>
