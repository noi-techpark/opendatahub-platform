<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { computed, useTemplateRef } from 'vue'
import { bodyIn, type ShownEntry } from '../../core/changelog/index.ts'
import { profileProse, useProfileHtml } from '../profile.ts'
import { useChangelogText } from './text.ts'

const props = defineProps<{ entry: Pick<ShownEntry, 'body'>; lang: Locale }>()

const text = useChangelogText(() => props.lang)
const body = computed(() => bodyIn(props.entry.body, props.lang))
const target = useTemplateRef<HTMLElement>('body')
useProfileHtml(target, () => body.value?.html)
</script>

<!-- The body is HTML within the provider profile allowlist, sanitised again here before it is shown. -->
<template>
  <div v-if="body" class="flex flex-col gap-2">
    <p v-if="body.lang !== lang" class="text-body-sm text-ink-muted">
      {{ text.entry.fallback }}
    </p>
    <div ref="body" :lang="body.lang" :class="profileProse" />
  </div>
</template>
