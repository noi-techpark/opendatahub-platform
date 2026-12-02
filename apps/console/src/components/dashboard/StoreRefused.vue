<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { useWidgetEnvironment } from '../../composables/use-widget-environment.ts'
import { offeredTo } from '../../dashboard/manifests.ts'
import { dangerZoneHref } from '../../settings/danger-zone.ts'
import { panelClass } from '../../ui/classes.ts'

const props = defineProps<{
  /**
   * Whose decision keeps the link out: the operator's deployment switch, or the person who has not
   * turned store widgets on, in which case `link` is opened again once they do.
   */
  reason: 'deployment' | 'account'
  link?: string
}>()

const emit = defineEmits<{
  dashboard: []
}>()

const { t } = useMessages()
const text = useManifestText()
const environment = useWidgetEnvironment()

const curated = computed(() =>
  offeredTo(environment.holder.value)
    .map((manifest) => text.title(manifest))
    .join(', '),
)
const account = computed(() => props.reason === 'account')
</script>

<template>
  <section
    class="mx-auto flex w-full max-w-2xl flex-col gap-4"
    aria-labelledby="store-refused-title"
    data-testid="store-refused"
    :data-reason="reason"
  >
    <div class="rounded-control border-warning bg-warning/10 border p-5">
      <h2
        id="store-refused-title"
        class="text-heading mb-3 flex items-center gap-2"
      >
        <Lock class="size-5" aria-hidden="true" />
        {{
          account
            ? t('dashboard.store.optIn.title')
            : t('dashboard.store.refused.title')
        }}
      </h2>
      <template v-if="account">
        <p class="text-body mb-3">{{ t('dashboard.store.optIn.what') }}</p>
        <p class="text-body mb-3">{{ t('dashboard.store.optIn.why') }}</p>
        <p class="text-body">{{ t('dashboard.store.optIn.how') }}</p>
      </template>
      <template v-else>
        <p class="text-body mb-3">{{ t('dashboard.store.refused.body') }}</p>
        <p class="text-body">{{ t('dashboard.store.refused.ask') }}</p>
      </template>
    </div>
    <div class="flex flex-wrap gap-3">
      <Button v-if="account" variant="primary" :href="dangerZoneHref(link)">{{
        t('dashboard.store.optIn.toDangerZone')
      }}</Button>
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
