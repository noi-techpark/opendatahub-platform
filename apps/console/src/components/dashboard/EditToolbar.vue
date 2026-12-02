<script setup lang="ts">
import { ExternalLink, Plus, TriangleAlert } from '@lucide/vue'
import { Button, StickyToolbar } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Breakpoint } from '../../dashboard/types.ts'

const props = defineProps<{
  canUndo: boolean
  dirty: boolean
  saving: boolean
  breakpoint: Breakpoint
  /** The webcomponent store's site, while store widgets run for this person (`useStoreGate`). */
  browseUrl?: string
  /** How many widgets of the webcomponent store the dashboard holds. */
  risky: number
}>()

/** Store widgets outlined, everything else dimmed. */
const highlight = defineModel<boolean>('highlight', { default: false })

const emit = defineEmits<{
  add: []
  undo: []
  reset: []
  cancel: []
  save: []
}>()

const { t } = useMessages()

const layoutName = computed(() =>
  t(
    props.breakpoint === 'lg'
      ? 'dashboard.toolbar.desktop'
      : props.breakpoint === 'md'
        ? 'dashboard.toolbar.tablet'
        : 'dashboard.toolbar.phone',
  ),
)
const status = computed(() =>
  t('dashboard.toolbar.status', {
    layout: layoutName.value,
    state: props.dirty
      ? t('dashboard.toolbar.unsaved')
      : t('dashboard.toolbar.unchanged'),
  }),
)
</script>

<template>
  <StickyToolbar :label="t('dashboard.toolbar.label')">
    <Button variant="accent" size="md" @click="emit('add')">
      <template #leading><Plus class="size-5" aria-hidden="true" /></template>
      {{ t('dashboard.page.addWidget') }}
    </Button>
    <Button
      v-if="browseUrl"
      variant="secondary"
      size="sm"
      :href="browseUrl"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="t('dashboard.toolbar.browseLabel')"
    >
      {{ t('dashboard.toolbar.browse') }}
      <template #trailing
        ><ExternalLink class="size-4" aria-hidden="true"
      /></template>
    </Button>
    <Button
      variant="ghost"
      size="sm"
      :disabled="!canUndo"
      @click="emit('undo')"
      >{{ t('dashboard.toolbar.undo') }}</Button
    >
    <Button variant="ghost" size="sm" @click="emit('reset')">{{
      t('dashboard.toolbar.reset')
    }}</Button>
    <button
      v-if="risky > 0"
      type="button"
      :aria-pressed="highlight"
      :class="[
        'text-body-sm min-h-touch flex items-center gap-1.5 rounded-full border px-3 font-semibold',
        highlight
          ? 'border-warning bg-warning/15 text-ink'
          : 'border-line-strong text-ink',
      ]"
      @click="highlight = !highlight"
    >
      <TriangleAlert class="size-4" aria-hidden="true" />
      {{ t('dashboard.toolbar.highlightRisky') }}
      <span class="text-ink-muted">{{ risky }}</span>
    </button>
    <template #actions>
      <Button variant="ghost" size="sm" @click="emit('cancel')">{{
        t('dashboard.toolbar.cancel')
      }}</Button>
      <Button size="sm" :loading="saving" @click="emit('save')">{{
        t('dashboard.toolbar.save')
      }}</Button>
    </template>
    <template #status>
      {{ status }}
      <template v-if="breakpoint !== 'lg'">
        {{ t('dashboard.toolbar.desktopKept') }}</template
      >
    </template>
  </StickyToolbar>
</template>
