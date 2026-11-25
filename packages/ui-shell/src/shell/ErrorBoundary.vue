<script setup lang="ts">
import { onErrorCaptured, ref, watch } from 'vue'
import ErrorPage from '../pages/ErrorPage.vue'

const props = defineProps<{
  /** The failure is cleared when this changes, for instance on every navigation. */
  resetKey?: string | number
  /** The page shows in the account frame, which pads it. */
  framed?: boolean
}>()

const failed = ref(false)

watch(
  () => props.resetKey,
  () => {
    failed.value = false
  },
)

onErrorCaptured((error) => {
  console.error(error)
  failed.value = true
  return false
})
</script>

<template>
  <ErrorPage v-if="failed" :framed="framed" @retry="failed = false" />
  <slot v-else />
</template>
