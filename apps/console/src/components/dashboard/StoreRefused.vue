<script setup lang="ts">
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { offeredTo } from '../../dashboard/manifests.ts'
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
const text = useManifestText()
const environment = useWidgetEnvironment()

const curated = computed(() =>
  offeredTo(environment.holder.value)
    .map((manifest) => text.title(manifest))
    .join(', '),
)
</script>

<!-- A store link the gate keeps out, answered with why and the curated widgets still offered. -->
<template>
  <section
    class="mx-auto flex w-full max-w-2xl flex-col gap-4"
    aria-labelledby="store-refused-title"
    data-testid="store-refused"
    :data-state="state"
  >
    <div class="rounded-control border-warning bg-warning/10 border p-5">
      <StoreGateNotice
        :state="state"
        subject="link"
        :return-to="link"
        @retry="emit('retry')"
      />
    </div>
    <div>
      <Button @click="emit('dashboard')">{{
        t('dashboard.store.refused.toDashboard')
      }}</Button>
    </div>
    <div :class="panelClass">
      <h3 class="text-body font-bold">
        {{ t('dashboard.store.refused.curated') }}
      </h3>
      <p class="text-body-sm text-ink-muted">{{ curated }}</p>
    </div>
  </section>
</template>
