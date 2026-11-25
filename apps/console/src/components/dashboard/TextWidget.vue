<script setup lang="ts">
import { TextBlock } from '@odh/design-system'
import type { Options } from '@odh/widgets/core'
import { computed } from 'vue'

const props = defineProps<{ options: Options }>()

const text = computed(() => String(props.options.text ?? '').trim())
</script>

<template>
  <div class="px-1">
    <TextBlock v-if="text" :text="text" />
  </div>
</template>
