<script setup lang="ts">
import { FormSection } from 'opendatahub-vue-design'

defineProps<{ id: string; title: string; description?: string }>()
</script>

<template>
  <div :id="id" class="scroll-mt-4">
    <FormSection :title="title" :aside="description">
      <div class="flex flex-col gap-4">
        <slot />
      </div>
    </FormSection>
  </div>
</template>
