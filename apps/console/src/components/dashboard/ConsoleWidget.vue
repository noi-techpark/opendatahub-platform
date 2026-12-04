<script setup lang="ts">
import type { Options } from '@opendatahub/widgets/core'
import ChangelogWidget from './ChangelogWidget.vue'
import LinkWidget from './LinkWidget.vue'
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
  <LinkWidget v-else-if="type === 'console.link'" :options="options" />
  <ToolsWidget v-else-if="type === 'console.tools'" />
  <TokensWidget v-else-if="type === 'console.tokens'" />
  <ChangelogWidget
    v-else-if="type === 'console.changelog'"
    :options="options"
  />
</template>
