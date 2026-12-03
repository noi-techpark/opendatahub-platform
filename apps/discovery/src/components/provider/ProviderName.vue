<script setup lang="ts">
import { SmartLink, focusRing } from 'opendatahub-vue-design'
import {
  providerName,
  providerPath,
  type ProviderRef,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'

const props = defineProps<{
  /** The organisation; absent when the data names none, which reads "Provider not named". */
  provider: ProviderRef | undefined
}>()

const { t } = useMessages()
const path = computed(() =>
  props.provider ? providerPath(props.provider) : undefined,
)
</script>

<!-- A registered provider links to its page; a free-text one has none and stays text. -->
<template>
  <SmartLink
    v-if="provider && path"
    :href="path"
    :class="['underline underline-offset-2', focusRing]"
  >
    {{ providerName(provider) }}
  </SmartLink>
  <span v-else-if="provider">{{ providerName(provider) }}</span>
  <span v-else class="text-ink-muted">{{
    t('discovery.provider.notNamed')
  }}</span>
</template>
