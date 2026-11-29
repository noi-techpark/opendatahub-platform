<script setup lang="ts">
import { Button, StickyToolbar } from 'opendatahub-vue-design'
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
  <StickyToolbar :label="t('dashboard.toolbar.label')">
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
