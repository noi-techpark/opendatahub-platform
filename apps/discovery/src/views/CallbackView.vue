<script setup lang="ts">
import { AuthCallbackPage } from '@opendatahub/ui-shell'
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <AuthCallbackPage
    @signed-in="(next) => router.replace(next)"
    @left="(next) => router.replace(next)"
    @sign-in-required="(next) => router.replace(next)"
  />
</template>
