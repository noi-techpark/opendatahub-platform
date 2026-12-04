<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { PillLink } from 'opendatahub-vue-design'
import {
  subjectKey,
  subjectName,
  type ShownEntry,
} from '../../core/changelog/index.ts'
import { subjectIcons } from './icons.ts'
import { useChangelogLinks } from './links.ts'
import { useChangelogText } from './text.ts'

const props = defineProps<{
  entry: Pick<ShownEntry, 'subjects'>
  lang: Locale
}>()

const text = useChangelogText(() => props.lang)
const links = useChangelogLinks()
</script>

<template>
  <ul
    v-if="entry.subjects.length"
    class="flex flex-wrap gap-2"
    :aria-label="text.entry.affects"
  >
    <li
      v-for="subject in entry.subjects"
      :key="`${subjectKey(subject)} ${subject.operation ?? ''}`"
    >
      <PillLink
        v-if="links.subject(subject)"
        :href="links.subject(subject)!"
        size="sm"
      >
        <span class="inline-flex items-center gap-1.5">
          <component
            :is="subjectIcons[subject.type]"
            class="text-ink-muted size-3.5"
            aria-hidden="true"
          />
          <span class="sr-only">{{ text.subjectTypes[subject.type] }}:</span>
          {{ subjectName(subject, lang) }}
        </span>
      </PillLink>
      <span
        v-else
        class="text-body-sm text-ink-muted inline-flex min-h-7 items-center gap-1.5"
      >
        <component
          :is="subjectIcons[subject.type]"
          class="size-3.5"
          aria-hidden="true"
        />
        <span class="sr-only">{{ text.subjectTypes[subject.type] }}:</span>
        {{ subjectName(subject, lang) }}
      </span>
    </li>
  </ul>
</template>
