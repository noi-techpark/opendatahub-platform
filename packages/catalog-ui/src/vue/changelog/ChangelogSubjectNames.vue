<script setup lang="ts">
import type { Locale } from '@opendatahub/i18n'
import { computed } from 'vue'
import { subjectName, type ShownEntry } from '../../core/changelog/index.ts'

const props = withDefaults(
  defineProps<{
    entry: Pick<ShownEntry, 'subjects'>
    lang: Locale
    max?: number
  }>(),
  { max: 2 },
)

const shown = computed(() =>
  props.entry.subjects
    .slice(0, props.max)
    .map((subject) => subjectName(subject, props.lang))
    .join(', '),
)
const more = computed(() => props.entry.subjects.length - props.max)
</script>

<template>
  <span v-if="shown"
    >{{ shown }}<template v-if="more > 0"> +{{ more }}</template></span
  >
</template>
