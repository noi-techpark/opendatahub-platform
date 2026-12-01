<script setup lang="ts">
import { useSession, useSessionState } from '@opendatahub/auth/vue'
import { onMounted } from 'vue'

/**
 * The address a page outside the apps links to for "Sign up": it opens Keycloak's registration,
 * which only an app can start (PKCE), and the person comes back to `next` signed in.
 */
const props = withDefaults(defineProps<{ next?: string }>(), { next: '/' })
const emit = defineEmits<{ 'signed-in': [next: string] }>()

const session = useSession()
const { signedIn } = useSessionState()

onMounted(() => {
  if (signedIn.value) emit('signed-in', props.next)
  else void session.register(props.next)
})
</script>

<template>
  <div />
</template>
