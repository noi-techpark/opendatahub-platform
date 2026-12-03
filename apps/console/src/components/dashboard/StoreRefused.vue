<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { panelClass } from '../../ui/classes.ts'
import type { StoreNoticeState } from '../../composables/use-store-gate.ts'
import StoreGateNotice from './StoreGateNotice.vue'

defineProps<{
  state: Exclude<StoreNoticeState, 'checking'>
  /** The store link, opened again once the person opts in. */
  link: string
}>()

const emit = defineEmits<{
  dashboard: []
  retry: []
}>()

const { t } = useMessages()
</script>

<!-- A store link the gate keeps out, answered with why and the way on. -->
<template>
  <section
    :class="[panelClass, 'mx-auto w-full max-w-2xl']"
    aria-labelledby="store-refused-title"
    data-testid="store-refused"
    :data-state="state"
  >
    <StoreGateNotice
      :state="state"
      subject="link"
      :return-to="link"
      @retry="emit('retry')"
    >
      <Button variant="ghost" @click="emit('dashboard')">{{
        state === 'opted-out'
          ? t('dashboard.store.optIn.notNow')
          : t('dashboard.store.refused.toDashboard')
      }}</Button>
    </StoreGateNotice>
  </section>
</template>
