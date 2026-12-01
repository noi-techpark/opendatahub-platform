<script setup lang="ts">
import { RegisterPage } from '@opendatahub/ui-shell'
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <RegisterPage @signed-in="(next) => router.replace(next)" />
</template>
