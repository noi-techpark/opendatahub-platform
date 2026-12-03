<script setup lang="ts">
import { useSessionState } from '@opendatahub/auth/vue'
import SignInRequiredPage from './SignInRequiredPage.vue'

/**
 * What a page that needs a session shows a visitor who has none: the prompt, never Keycloak. While
 * a hint says a session is alive and Keycloak has not answered, the page itself shows; it asks for
 * nothing until the token is there.
 */
defineProps<{ required: boolean }>()

const { status } = useSessionState()
</script>

<template>
  <SignInRequiredPage v-if="required && status === 'signed-out'" />
  <slot v-else />
</template>
