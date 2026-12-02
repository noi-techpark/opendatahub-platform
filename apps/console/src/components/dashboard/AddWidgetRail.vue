<script setup lang="ts">
import { ChevronLeft } from '@lucide/vue'
import { Button, Drawer } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { AddFlow } from '../../composables/use-add-flow.ts'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import type { PlacedWidget, WidgetManifest } from '../../dashboard/types.ts'
import DraftPanel from './DraftPanel.vue'
import StoreBrowseCard from './StoreBrowseCard.vue'
import WidgetCatalogue from './WidgetCatalogue.vue'

const props = defineProps<{
  flow: AddFlow
  widgets: PlacedWidget[]
  full: boolean
  /** `right` floats over the dashboard's edge on a wide screen, `bottom` over its lower part otherwise. */
  side: 'right' | 'bottom'
}>()

const emit = defineEmits<{
  /** A widget was put into the dashboard, or asked to be shown again. */
  show: [id: string]
  commit: []
}>()

const { t } = useMessages()
const text = useManifestText()

/**
 * Folded into a tab, so the dashboard under the drawer can be seen and the draft placed. A bottom
 * sheet's tab stays centred on the lower edge, clear of the dashboard's top.
 */
const minimized = ref(false)

const pending = computed(() => props.flow.pending)
const options = computed(
  () =>
    props.widgets.find((widget) => widget.id === pending.value?.id)?.options ??
    {},
)
const tabText = computed(() => {
  const current = pending.value
  if (!current) return t('dashboard.catalogue.title')
  return t('dashboard.rail.tabPending', {
    title: current.store?.ref.title || text.title(current.manifest),
  })
})

watch(
  () => pending.value?.id,
  () => (minimized.value = false),
)

function choose(manifest: WidgetManifest) {
  const id = props.flow.choose(manifest)
  if (id) emit('show', id)
}

function onOpen(open: boolean) {
  if (!open) props.flow.close()
}

// Esc on a draft takes it back out and returns to the list; on the list it closes the drawer.
function onEscape(event: KeyboardEvent) {
  if (!pending.value) return
  event.preventDefault()
  props.flow.discard()
}
</script>

<template>
  <Drawer
    v-model:minimized="minimized"
    :open="true"
    :title="t('dashboard.catalogue.title')"
    :side="side"
    :modal="false"
    minimizable
    :tab-position="side === 'right' ? 'start' : 'center'"
    tab-tone="accent"
    :minimize-label="t('dashboard.rail.minimize')"
    :close-label="t('common.close')"
    @update:open="onOpen"
    @escape-key-down="onEscape"
  >
    <div class="flex flex-col gap-4 p-4" data-testid="add-widget-rail">
      <template v-if="pending">
        <Button
          class="self-start"
          variant="ghost"
          size="sm"
          @click="flow.discard()"
        >
          <template #leading
            ><ChevronLeft class="size-4" aria-hidden="true"
          /></template>
          {{ t('dashboard.rail.back') }}
        </Button>
        <DraftPanel
          :pending="pending"
          :cell="flow.cell"
          :options="options"
          @update="(value) => flow.update(value)"
          @resize="(size) => flow.resize(size)"
          @nudge="(dx, dy) => flow.nudge(dx, dy)"
          @show="emit('show', pending.id)"
        />
      </template>
      <template v-else>
        <StoreBrowseCard />
        <WidgetCatalogue :full="full" @choose="choose" />
      </template>
    </div>

    <template v-if="pending" #footer>
      <div class="flex items-center justify-end gap-3">
        <Button variant="ghost" @click="flow.discard()">{{
          t('dashboard.rail.cancel')
        }}</Button>
        <Button variant="primary" @click="emit('commit')">{{
          t('dashboard.rail.add')
        }}</Button>
      </div>
    </template>

    <template #tab>{{ tabText }}</template>
  </Drawer>
</template>
