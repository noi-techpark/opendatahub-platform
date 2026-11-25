<script setup lang="ts">
import { Button } from '@odh/design-system'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { Breakpoint } from '../../dashboard/types.ts'

const props = defineProps<{
  canUndo: boolean
  dirty: boolean
  saving: boolean
  breakpoint: Breakpoint
}>()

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
  <div
    class="border-line bg-surface sticky top-[var(--odh-header-height,65px)] z-20 -mx-1 flex flex-wrap items-center gap-x-2 gap-y-2 border-b px-1 py-3"
    role="toolbar"
    :aria-label="t('dashboard.toolbar.label')"
  >
    <Button size="sm" @click="emit('add')">{{
      t('dashboard.page.addWidget')
    }}</Button>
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
    <span class="ml-auto flex items-center gap-2">
      <Button variant="ghost" size="sm" @click="emit('cancel')">{{
        t('dashboard.toolbar.cancel')
      }}</Button>
      <Button size="sm" :loading="saving" @click="emit('save')">{{
        t('dashboard.toolbar.save')
      }}</Button>
    </span>
    <p class="text-body-sm text-ink-muted basis-full">
      {{ status }}
      <template v-if="breakpoint !== 'lg'">
        {{ t('dashboard.toolbar.desktopKept') }}</template
      >
    </p>
  </div>
</template>
