<script setup lang="ts">
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { RevisionDiff } from '../../../composables/engine-types.ts'
import { parseUnifiedDiff } from './bindings.ts'

const props = defineProps<{ diff: RevisionDiff; label: string }>()

const { t } = useMessages()
const lines = computed(() => parseUnifiedDiff(props.diff.unified))
const kinds: Record<string, string> = {
  file: 'font-semibold text-ink-muted',
  hunk: 'bg-surface-muted text-ink',
  add: 'bg-success-soft text-ink',
  remove: 'bg-danger-soft text-ink',
  context: 'text-ink',
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-body-sm text-ink-muted">
      {{
        t('backoffice.pipelines.bindings.diff.compared', {
          to: diff.to,
          from: diff.from,
        })
      }}
    </p>
    <p v-if="!lines.length" class="text-body-sm text-ink-muted">
      {{ t('backoffice.pipelines.bindings.diff.same') }}
    </p>
    <pre
      v-else
      class="border-line bg-surface-muted rounded-control text-body-sm max-h-[32rem] overflow-auto border"
      tabindex="0"
      role="region"
      :aria-label="label"
    ><code class="block min-w-max"><span
      v-for="(line, index) in lines"
      :key="index"
      class="block whitespace-pre px-3"
      :class="kinds[line.kind]"
      :data-kind="line.kind"
    >{{ line.text || ' ' }}</span></code></pre>
  </div>
</template>
