<script setup lang="ts">
import { ExternalLink, Plus, Puzzle, TriangleAlert } from '@lucide/vue'
import { Button, ChoiceChip, StickyToolbar } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useLinkOut } from '../../composables/use-leave-guard.ts'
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
const add = ref<InstanceType<typeof Button>>()
const linkOut = useLinkOut()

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

defineExpose({
  focusAdd: () => (add.value?.$el as HTMLElement | undefined)?.focus(),
})
</script>

<template>
  <!-- Edge to edge of the grid's own area, which reaches 16 px past the column, so no widget shows beside the bar; a side sheet over it asks the page to inset its buttons. -->
  <StickyToolbar
    :label="t('dashboard.toolbar.label')"
    class="!-mx-4 !pl-[var(--bar-pl,1rem)] !pr-[var(--bar-pr,1rem)]"
  >
    <Button ref="add" variant="primary" size="sm" @click="emit('add')">
      <template #leading><Plus class="size-4" aria-hidden="true" /></template>
      {{ t('dashboard.page.addWidget') }}
    </Button>
    <Button
      v-if="browseUrl"
      variant="secondary"
      size="sm"
      :href="browseUrl"
      @click="linkOut"
    >
      <template #leading><Puzzle class="size-4" aria-hidden="true" /></template>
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
    <ChoiceChip v-if="risky > 0" v-model:selected="highlight">
      <TriangleAlert class="mr-1.5 size-4" aria-hidden="true" />
      {{ t('dashboard.toolbar.highlightRisky') }}
      <span class="ml-1.5 opacity-75">{{ risky }}</span>
    </ChoiceChip>
    <template #actions>
      <Button variant="ghost" size="sm" @click="emit('cancel')">{{
        t('dashboard.toolbar.cancel')
      }}</Button>
      <Button
        variant="primary"
        size="sm"
        :loading="saving"
        @click="emit('save')"
        >{{ t('dashboard.toolbar.save') }}</Button
      >
    </template>
    <template #status>
      {{ status }}
      <template v-if="breakpoint !== 'lg'">
        {{ t('dashboard.toolbar.desktopKept') }}</template
      >
    </template>
  </StickyToolbar>
</template>
