<script setup lang="ts">
import { SectionHeading, TextBlock } from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { computed } from 'vue'

const props = defineProps<{ options: Options }>()

const title = computed(() => String(props.options.title ?? '').trim())
const description = computed(() =>
  String(props.options.description ?? '').trim(),
)
</script>

<template>
  <!-- A phone's narrow row holds a description of two lines only in smaller type. -->
  <div
    class="max-sm:[&_p]:text-body-sm flex h-full flex-col justify-center px-1 max-sm:[&_p]:mt-1"
  >
    <SectionHeading
      v-if="title"
      :title="title"
      :description="description || undefined"
    />
    <TextBlock v-else-if="description" :text="description" tone="muted" />
  </div>
</template>
