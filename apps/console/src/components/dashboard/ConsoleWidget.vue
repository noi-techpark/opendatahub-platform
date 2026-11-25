<script setup lang="ts">
import type { Options } from '@odh/widgets/core'
import AccessWidget from './AccessWidget.vue'
import DatabrowserLinkWidget from './DatabrowserLinkWidget.vue'
import SectionTitleWidget from './SectionTitleWidget.vue'
import TextWidget from './TextWidget.vue'
import TokensWidget from './TokensWidget.vue'
import ToolsWidget from './ToolsWidget.vue'

defineProps<{ type: string; options: Options }>()
</script>

<template>
  <SectionTitleWidget
    v-if="type === 'console.section-title'"
    :options="options"
  />
  <TextWidget v-else-if="type === 'console.text'" :options="options" />
  <DatabrowserLinkWidget
    v-else-if="type === 'console.databrowser-link'"
    :options="options"
  />
  <ToolsWidget v-else-if="type === 'console.tools'" />
  <AccessWidget v-else-if="type === 'console.access'" />
  <TokensWidget v-else-if="type === 'console.tokens'" />
</template>
