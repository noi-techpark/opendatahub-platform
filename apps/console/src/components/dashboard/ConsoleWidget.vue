<script setup lang="ts">
import type { Options } from '@opendatahub/widgets/core'
import { computed } from 'vue'
import { consoleWidgets } from './console-widgets.ts'

const props = defineProps<{ type: string; options: Options }>()

const registration = computed(() => consoleWidgets[props.type])
</script>

<template>
  <component
    :is="registration.component"
    v-if="registration"
    v-bind="registration.options ? { options } : {}"
  />
</template>
