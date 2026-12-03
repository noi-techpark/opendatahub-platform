<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { SmartLink, Tag, focusRing } from 'opendatahub-vue-design'
import {
  accessRequestFor,
  accessRequestPath,
  deciderKey,
  type DistributionProvider,
} from '@opendatahub/catalog-ui'
import { I18nT, useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import ProviderName from '../provider/ProviderName.vue'

const props = defineProps<{
  providers: DistributionProvider[]
  /** Whose request step a closed provider's link leads to. */
  distributionId: string
}>()

// One closed entry is the whole request; with several, a card asks for its own provider's data, or for
// the data of the entries that name no provider.
const closedCount = computed(
  () => props.providers.filter((entry) => entry.closed).length,
)
const requestPath = (entry: DistributionProvider) =>
  accessRequestPath(
    'distribution',
    props.distributionId,
    closedCount.value > 1 ? deciderKey(entry) : undefined,
  )

const { t } = useMessages()
</script>

<template>
  <ul class="grid gap-3 md:grid-cols-2">
    <li
      v-for="(entry, index) in providers"
      :key="index"
      class="border-line rounded-control bg-surface flex flex-col gap-1.5 border p-4"
    >
      <ProviderName :provider="entry.provider" class="font-bold" />
      <I18nT
        v-if="entry.technicalProvider"
        keypath="discovery.distribution.providerList.technical"
        tag="span"
        scope="global"
        class="text-body-sm text-ink-muted"
      >
        <template #name>
          <ProviderName :provider="entry.technicalProvider" />
        </template>
      </I18nT>
      <span v-if="entry.license" class="text-body-sm">
        {{
          t('discovery.distribution.providerList.license', {
            license: entry.license,
          })
        }}
      </span>
      <span>
        <Tag :tone="entry.closed ? 'warning' : 'success'">
          <Lock v-if="entry.closed" aria-hidden="true" />{{
            entry.closed
              ? t('discovery.distribution.providerList.closed')
              : t('discovery.distribution.providerList.open')
          }}
        </Tag>
      </span>
      <SmartLink
        v-if="accessRequestFor(entry)"
        :href="requestPath(entry)"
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
