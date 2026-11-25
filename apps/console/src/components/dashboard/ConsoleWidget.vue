<script setup lang="ts">
import AccessWidget from './AccessWidget.vue'
import TokensWidget from './TokensWidget.vue'
import ToolsWidget from './ToolsWidget.vue'

defineProps<{ type: string }>()
</script>

<template>
  <ToolsWidget v-if="type === 'console.tools'" />
  <AccessWidget v-else-if="type === 'console.access'" />
  <TokensWidget v-else-if="type === 'console.tokens'" />
</template>
