<script setup lang="ts">
import { useSessionState } from '@opendatahub/auth/vue'
import { NotFoundPage } from '@opendatahub/ui-shell'

// A signed-in person sees it in the account frame, which pads the page; a visitor in the site frame.
const { status } = useSessionState()
</script>

<template>
  <NotFoundPage :framed="status !== 'signed-out'" />
</template>
