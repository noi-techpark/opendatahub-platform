<script setup lang="ts">
import { Alert, Button, container, PageHeader } from 'opendatahub-vue-design'
import { useSession } from '@opendatahub/auth/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { useRoute } from 'vue-router'
import type { PinPreset } from '../../composables/use-pin-preset.ts'
import { panelClass } from '../../ui/classes.ts'

defineProps<{ pin: PinPreset }>()

const { t } = useMessages()
const route = useRoute()
const session = useSession()
</script>

<template>
  <div :class="[container, 'flex max-w-[920px] flex-col gap-6 py-6 sm:py-8']">
    <PageHeader :title="t('dashboard.pin.signedOutTitle')" />
    <section
      v-if="pin.pin"
      :class="[panelClass, 'flex flex-col gap-3']"
      data-testid="pin-signed-out"
    >
      <p class="text-body-sm text-ink-muted">
        {{ t('dashboard.pin.wantsToAdd', { tool: pin.toolLabel }) }}
      </p>
      <p class="text-body-lg font-bold">{{ pin.signedOutTitle }}</p>
      <p class="text-body text-ink-muted">
        {{ t('dashboard.pin.afterSignIn', { kind: pin.kindLabel }) }}
      </p>
    </section>
    <Alert v-else-if="pin.problem" tone="danger" :title="pin.problem.title">{{
      pin.problem.text
    }}</Alert>
    <div v-if="pin.pin" class="flex flex-wrap gap-3">
      <Button size="lg" @click="session.signIn(route.fullPath)">{{
        t('dashboard.pin.signIn')
      }}</Button>
      <Button v-if="pin.toolOrigin" variant="ghost" :href="pin.toolOrigin">{{
        t('dashboard.pin.cancelTo', { tool: pin.toolLabel })
      }}</Button>
    </div>
  </div>
</template>
