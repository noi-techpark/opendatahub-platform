<script setup lang="ts">
import { ChevronLeft, X } from '@lucide/vue'
import { Button, IconButton } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import type { AddFlow } from '../../composables/use-add-flow.ts'
import type { PlacedWidget, WidgetManifest } from '../../dashboard/types.ts'
import DraftPanel from './DraftPanel.vue'
import WidgetCatalogue from './WidgetCatalogue.vue'

const props = defineProps<{
  flow: AddFlow
  widgets: PlacedWidget[]
  full: boolean
  /** Beside the grid on a wide screen; a sheet over the lower half otherwise. */
  docked: boolean
  browseUrl?: string
}>()

const emit = defineEmits<{
  /** A widget was put into the dashboard, or asked to be shown again. */
  show: [id: string]
  commit: []
}>()

const { t } = useMessages()

const pending = computed(() => props.flow.pending)
const options = computed(
  () =>
    props.widgets.find((widget) => widget.id === pending.value?.id)?.options ??
    {},
)

function choose(manifest: WidgetManifest) {
  const id = props.flow.choose(manifest)
  if (id) emit('show', id)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  if (pending.value) props.flow.discard()
  else props.flow.close()
}
</script>

<template>
  <aside
    role="dialog"
    aria-modal="false"
    aria-labelledby="add-widget-rail-title"
    :class="[
      'bg-surface border-line flex flex-col',
      docked
        ? 'rounded-control sticky top-4 h-[calc(100dvh-2rem)] w-[380px] shrink-0 border'
        : 'fixed inset-x-0 bottom-0 z-30 max-h-[55dvh] border-t shadow-lg',
    ]"
    data-testid="add-widget-rail"
    @keydown="onKeydown"
  >
    <header
      class="border-line flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3"
    >
      <h2
        id="add-widget-rail-title"
        :class="pending ? 'sr-only' : 'text-title-sm'"
      >
        {{ t('dashboard.catalogue.title') }}
      </h2>
      <button
        v-if="pending"
        type="button"
        class="min-h-touch text-body flex items-center gap-1 font-bold underline underline-offset-2"
        @click="flow.discard()"
      >
        <ChevronLeft class="size-4" aria-hidden="true" />
        {{ t('dashboard.rail.back') }}
      </button>
      <IconButton :label="t('common.close')" size="md" @click="flow.close()">
        <X class="size-5" aria-hidden="true" />
      </IconButton>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto p-4">
      <DraftPanel
        v-if="pending"
        :pending="pending"
        :cell="flow.cell"
        :options="options"
        @update="(value) => flow.update(value)"
        @resize="(size) => flow.resize(size)"
        @nudge="(dx, dy) => flow.nudge(dx, dy)"
        @show="emit('show', pending.id)"
      />
      <WidgetCatalogue
        v-else
        :full="full"
        :browse-url="browseUrl"
        @choose="choose"
      />
    </div>

    <footer
      v-if="pending"
      class="border-line flex shrink-0 items-center justify-end gap-3 border-t p-4"
    >
      <Button variant="ghost" @click="flow.discard()">{{
        t('dashboard.rail.cancel')
      }}</Button>
      <Button variant="accent" @click="emit('commit')">{{
        t('dashboard.rail.add')
      }}</Button>
    </footer>
  </aside>
</template>
