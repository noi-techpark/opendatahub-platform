<script setup lang="ts">
import { useSession } from '@opendatahub/auth/vue'
import { AuthCallbackPage } from '@opendatahub/ui-shell'
import { useRouter } from 'vue-router'

const session = useSession()
const router = useRouter()

// Keycloak had no session for a pin link: the link's own page explains and offers to sign in,
// where every other page goes to Keycloak's login.
function signInRequired(next: string) {
  if (new URL(next, window.location.origin).pathname === '/pin') {
    void router.replace(next)
    return
  }
  void session.signIn(next)
}
</script>

<template>
  <AuthCallbackPage
    @signed-in="(next) => router.replace(next)"
    @left="(next) => router.replace(next)"
    @sign-in-required="signInRequired"
  />
</template>
