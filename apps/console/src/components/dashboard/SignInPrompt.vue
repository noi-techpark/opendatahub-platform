<script setup lang="ts">
import { Button, container, PageHeader } from 'opendatahub-vue-design'
import { useSession } from '@opendatahub/auth/vue'
import { useRoute } from 'vue-router'

defineProps<{
  title: string
  signInLabel: string
  /** False while the link cannot be acted on: no sign-in is offered then. */
  canSignIn: boolean
}>()

const route = useRoute()
const session = useSession()
</script>

<!-- A link that asks for the dashboard, opened signed out: signing in comes back to the same link. -->
<template>
  <div :class="[container, 'flex max-w-[920px] flex-col gap-6 py-6 sm:py-8']">
    <PageHeader :title="title" />
    <slot />
    <div v-if="canSignIn" class="flex flex-wrap gap-3">
      <Button size="lg" @click="session.signIn(route.fullPath)">{{
        signInLabel
      }}</Button>
      <slot name="actions" />
    </div>
  </div>
</template>
