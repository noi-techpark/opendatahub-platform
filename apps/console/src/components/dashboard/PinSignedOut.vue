<script setup lang="ts">
import { Alert, Button } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import type { PinPreset } from '../../composables/use-pin-preset.ts'
import { panelClass } from '../../ui/classes.ts'
import SignInPrompt from './SignInPrompt.vue'

defineProps<{ pin: PinPreset }>()

const { t } = useMessages()
</script>

<template>
  <SignInPrompt
    :title="t('dashboard.pin.signedOutTitle')"
    :sign-in-label="t('dashboard.pin.signIn')"
    :can-sign-in="!!pin.pin"
  >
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
    <template #actions>
      <Button v-if="pin.toolOrigin" variant="ghost" :href="pin.toolOrigin">{{
        t('dashboard.pin.cancelTo', { tool: pin.toolLabel })
      }}</Button>
    </template>
  </SignInPrompt>
</template>
