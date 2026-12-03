<script setup lang="ts">
import type { RailSide } from '../../ui/rail.ts'
import { ChevronLeft, ChevronUp, Eye, Minus, X } from '@lucide/vue'
import { Button, IconButton } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, nextTick, ref, watch } from 'vue'
import type { AddFlow, Pending } from '../../composables/use-add-flow.ts'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import type { Fact } from '../../dashboard/summary.ts'
import type { PlacedWidget } from '../../dashboard/types.ts'
import DraftPanel from './DraftPanel.vue'
import RailHeader from './RailHeader.vue'
import RailSheet from './RailSheet.vue'
import RiskyPopover from './RiskyPopover.vue'

const props = defineProps<{
  flow: AddFlow
  pending: Pending
  widgets: PlacedWidget[]
  side: RailSide
  /** What the pin's tool said about its view. */
  facts: Fact[]
  headingId: string
}>()

const emit = defineEmits<{
  show: [id: string]
  commit: []
}>()

const { t } = useMessages()
const text = useManifestText()

const tab = ref('basics')
watch(
  () => props.pending.id,
  () => (tab.value = 'basics'),
)

const placed = computed(() =>
  props.widgets.find((widget) => widget.id === props.pending.id),
)
const title = computed(() => {
  const { store, manifest } = props.pending
  if (store) return store.ref.title
  return placed.value
    ? text.named(manifest, placed.value)
    : text.title(manifest)
})
const source = computed(() => {
  const { store, origin, manifest } = props.pending
  if (store) {
    return store.publisher
      ? t('dashboard.rail.source.store', { publisher: store.publisher })
      : t('dashboard.rail.source.storeUnknown')
  }
  if (origin) {
    return t('dashboard.rail.source.pin', {
      tool: t(`dashboard.pin.tools.${origin.tool}` as MessageKey),
      kind: t(`dashboard.pin.kinds.${origin.kind}` as MessageKey),
    })
  }
  return text.title(manifest)
})
const fromList = computed(() => !props.pending.store && !props.pending.origin)

const bar = ref<HTMLElement>()
async function minimize(value: boolean) {
  props.flow.minimize(value)
  await nextTick()
  if (value) {
    bar.value?.querySelector<HTMLElement>('[data-expand]')?.focus()
  } else {
    document.getElementById(props.headingId)?.focus({ preventScroll: true })
  }
}
defineExpose({ minimize })
</script>

<template>
  <RailSheet :side="side" :minimized="flow.minimized" :labelledby="headingId">
    <template #header>
      <RailHeader :id="headingId">
        <template v-if="fromList" #leading>
          <IconButton
            :label="t('dashboard.rail.backTo')"
            size="md"
            @click="flow.discard()"
          >
            <ChevronLeft class="size-5" aria-hidden="true" />
          </IconButton>
        </template>
        {{ title }}
        <template v-if="pending.store || source !== title" #source>
          <span>{{ source }}</span>
          <RiskyPopover
            v-if="pending.store"
            :widget="pending.store"
            :given="pending.given ?? {}"
          />
        </template>
        <template #actions>
          <IconButton
            :label="t('dashboard.rail.showIt')"
            size="md"
            @click="emit('show', pending.id)"
          >
            <Eye class="size-5" aria-hidden="true" />
          </IconButton>
          <IconButton
            :label="t('dashboard.rail.minimize')"
            size="md"
            @click="minimize(true)"
          >
            <Minus class="size-5" aria-hidden="true" />
          </IconButton>
          <IconButton
            :label="t('dashboard.rail.closeWithout')"
            size="md"
            @click="flow.close()"
          >
            <X class="size-5" aria-hidden="true" />
          </IconButton>
        </template>
      </RailHeader>
    </template>

    <DraftPanel
      v-model:tab="tab"
      :pending="pending"
      :cell="flow.cell"
      :options="placed?.options ?? {}"
      :widgets="widgets"
      :facts="facts"
      @update="(value) => flow.update(value)"
      @resize="(size) => flow.resize(size)"
      @nudge="(dx, dy) => flow.nudge(dx, dy)"
    />

    <template #footer>
      <div class="flex items-center justify-end gap-3">
        <Button variant="ghost" @click="flow.close()">{{
          t('dashboard.rail.cancel')
        }}</Button>
        <Button variant="primary" @click="emit('commit')">{{
          t('dashboard.rail.add')
        }}</Button>
      </div>
    </template>

    <template #bar>
      <div ref="bar" class="flex min-w-0 flex-1 items-center gap-2">
        <span class="min-w-0 flex-1 truncate font-semibold">{{
          t('dashboard.rail.tabPending', { title })
        }}</span>
        <IconButton
          :label="t('dashboard.rail.expand')"
          size="md"
          data-expand
          @click="minimize(false)"
        >
          <ChevronUp class="size-5" aria-hidden="true" />
        </IconButton>
        <Button variant="primary" size="sm" @click="emit('commit')">{{
          t('dashboard.rail.add')
        }}</Button>
      </div>
    </template>
  </RailSheet>
</template>
