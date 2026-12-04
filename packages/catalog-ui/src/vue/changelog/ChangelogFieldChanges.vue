<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { FactList, type FactItem } from 'opendatahub-vue-design'
import { computed } from 'vue'
import {
  subjectKey,
  subjectName,
  subjectsWithFields,
  type ShownEntry,
} from '../../core/changelog/index.ts'
import { useChangelogText } from './text.ts'

const props = defineProps<{
  entry: Pick<ShownEntry, 'subjects'>
  lang: Locale
}>()

const text = useChangelogText(() => props.lang)
const changes = ['added', 'deprecated', 'removed'] as const

const groups = computed(() =>
  subjectsWithFields(props.entry.subjects).map((subject) => ({
    key: `${subjectKey(subject)} ${subject.operation ?? ''}`,
    operation: subject.operation,
    name: subjectName(subject, props.lang),
    items: changes
      .filter((change) => subject.fields?.[change]?.length)
      .map((change): FactItem => ({
        label: text.value.entry[change],
        value: subject.fields![change]!.join(', '),
        mono: true,
      })),
  })),
)
</script>

<template>
  <div v-if="groups.length" class="flex flex-col gap-4">
    <div v-for="group in groups" :key="group.key" class="flex flex-col gap-1">
      <p class="text-body">
        <template v-if="group.operation">
          <code class="font-mono font-semibold">{{ group.operation }}</code>
          <span class="text-ink-muted"> · {{ group.name }}</span>
        </template>
        <span v-else class="font-semibold">{{ group.name }}</span>
      </p>
      <FactList :items="group.items" variant="compact" />
    </div>
  </div>
</template>
