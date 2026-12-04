<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { Tag } from 'opendatahub-vue-design'
import type { ShownEntry } from '../../core/changelog/index.ts'
import { BreakingIcon, kindIcons } from './icons.ts'
import { useChangelogText } from './text.ts'

const props = defineProps<{
  entry: Pick<ShownEntry, 'kind' | 'severity'>
  lang: Locale
  /** One of the two tags alone, for a table column. */
  only?: 'kind' | 'severity'
  /** Lists mark only breaking entries; a notice shows on the entry page and in the backoffice. */
  breakingOnly?: boolean
}>()

const text = useChangelogText(() => props.lang)
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-2">
    <Tag v-if="only !== 'severity'" tone="outline">
      <component :is="kindIcons[entry.kind]" aria-hidden="true" />
      {{ text.kinds[entry.kind] }}
    </Tag>
    <template v-if="only !== 'kind'">
      <Tag v-if="entry.severity === 'breaking'" tone="danger">
        <BreakingIcon aria-hidden="true" />
        {{ text.severities.breaking }}
      </Tag>
      <Tag
        v-else-if="entry.severity === 'notice' && !breakingOnly"
        tone="warning"
      >
        {{ text.severities.notice }}
      </Tag>
      <span v-else-if="only === 'severity'" class="text-body text-ink-muted">
        {{ text.severities.info }}
      </span>
    </template>
  </span>
</template>
