<script setup lang="ts">
import { CalendarClock, Wrench } from '@lucide/vue'
import type { Locale } from '@opendatahub/i18n'
import { computed } from 'vue'
import { effectiveOf, type ShownEntry } from '../../core/changelog/index.ts'
import { effectiveText, useChangelogText } from './text.ts'

const props = defineProps<{
  entry: Pick<
    ShownEntry,
    'kind' | 'severity' | 'effectiveAt' | 'effectiveUntil'
  >
  lang: Locale
  /** The line of a list: no icon, and the window without its label. */
  inline?: boolean
}>()

const text = useChangelogText(() => props.lang)
const effective = computed(() => effectiveOf(props.entry, new Date()))
const line = computed(() =>
  effective.value ? effectiveText(effective.value, props.lang) : undefined,
)
</script>

<template>
  <span
    v-if="effective && line && inline"
    :class="effective.urgent ? 'text-danger font-semibold' : 'text-ink-muted'"
    :title="line.utc"
    >{{ line.text }}</span
  >
  <p
    v-else-if="effective && line"
    class="text-body flex items-start gap-1.5"
    :class="effective.urgent ? 'text-danger font-semibold' : 'text-ink'"
  >
    <component
      :is="effective.kind === 'window' ? Wrench : CalendarClock"
      class="mt-0.5 size-4 shrink-0"
      aria-hidden="true"
    />
    <span :title="line.utc">
      <template v-if="effective.kind === 'window'"
        >{{ text.entry.window }}: </template
      >{{ line.text }}
    </span>
  </p>
</template>
