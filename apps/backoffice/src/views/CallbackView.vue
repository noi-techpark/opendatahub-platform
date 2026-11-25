<script setup lang="ts">
import { useSession } from '@opendatahub/auth/vue'
import { AuthCallbackPage } from '@opendatahub/ui-shell'
import { useRouter } from 'vue-router'

const session = useSession()
const router = useRouter()
</script>

<template>
  <AuthCallbackPage
    @signed-in="(next) => router.replace(next)"
    @left="(next) => router.replace(next)"
    @sign-in-required="(next) => session.signIn(next)"
  />
</template>
