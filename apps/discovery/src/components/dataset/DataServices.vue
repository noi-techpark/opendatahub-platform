<script setup lang="ts">
import { SmartLink, focusRing } from '@odh/design-system'
import {
  labelIn,
  langOf,
  type DataServiceSummary,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'

defineProps<{ services: DataServiceSummary[] }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
</script>

<template>
  <section aria-labelledby="services-heading">
    <h2 id="services-heading" class="text-title-md sm:text-title mb-3">
      {{ t('discovery.dataset.services') }}
    </h2>
    <p v-if="!services.length" class="text-body text-ink-muted">
      {{ t('discovery.dataset.noServices') }}
    </p>
    <ul v-else class="grid gap-3 md:grid-cols-2">
      <li
        v-for="service in services"
        :key="service.id"
        class="border-line rounded-control bg-surface flex flex-col gap-1 border p-4"
      >
        <span class="font-bold" :lang="langOf(service.title, lang)">
          {{ labelIn(service.title, lang) }}
        </span>
        <SmartLink
          :href="service.endpointURL"
          :class="['text-body-sm break-all font-mono underline', focusRing]"
        >
          {{ service.endpointURL }}
        </SmartLink>
        <SmartLink
          v-if="service.endpointDescription"
          :href="service.endpointDescription"
          :class="[
            'text-body-sm font-bold underline underline-offset-2',
            focusRing,
          ]"
        >
          {{ t('discovery.dataset.documentation') }}
        </SmartLink>
      </li>
    </ul>
  </section>
</template>
