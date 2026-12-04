<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { Alert, Button, EmptyState, SmartLink } from 'opendatahub-vue-design'
import type { ShownEntry } from '../../core/changelog/index.ts'
import ChangelogCompactItem from './ChangelogCompactItem.vue'
import { useChangelogText } from './text.ts'

/**
 * The one composition of a short feed: discovery's dataset and distribution panels, the console widget
 * and the changelog element render it, each with the entries of its own subjects.
 */
const props = defineProps<{
  entries: readonly ShownEntry[]
  lang: Locale
  state: 'ready' | 'loading' | 'error'
  expandable?: boolean
  /** An entry shown with its details unfolded. */
  openId?: string
  /** The full list for the same filters; its label defaults to "All changes". */
  moreHref?: string
  moreLabel?: string
}>()

defineEmits<{ retry: [] }>()

const text = useChangelogText(() => props.lang)
</script>

<template>
  <div class="flex flex-col gap-2">
    <p
      v-if="state === 'loading'"
      class="text-body text-ink-muted py-3"
      role="status"
    >
      {{ text.feed.loading }}
    </p>
    <div
      v-else-if="state === 'error'"
      class="flex flex-col items-start gap-3 py-2"
    >
      <Alert tone="danger">{{ text.feed.failed }}</Alert>
      <Button size="sm" @click="$emit('retry')">{{ text.feed.retry }}</Button>
    </div>
    <EmptyState v-else-if="!entries.length">{{ text.feed.empty }}</EmptyState>
    <ul v-else class="divide-line divide-y">
      <li v-for="entry in entries" :key="entry.id">
        <ChangelogCompactItem
          :entry="entry"
          :lang="lang"
          :expandable="expandable"
          :open="entry.id === openId"
        />
      </li>
    </ul>
    <SmartLink
      v-if="moreHref && state === 'ready'"
      :href="moreHref"
      class="text-body text-accent w-fit font-semibold underline"
    >
      {{ moreLabel ?? text.feed.allChanges }}
    </SmartLink>
  </div>
</template>
