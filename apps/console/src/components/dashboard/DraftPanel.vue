<script setup lang="ts">
import { InlineNotice, Tabs } from 'opendatahub-vue-design'
import type { MessageKey } from '@opendatahub/i18n'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { Pending } from '../../composables/use-add-flow.ts'
import { hasCopy } from '../../dashboard/copies.ts'
import { editableFields } from '../../dashboard/options.ts'
import type { Fact } from '../../dashboard/summary.ts'
import type { Cell, PlacedWidget, Size } from '../../dashboard/types.ts'
import AboutWidget from './AboutWidget.vue'
import OptionsForm from './OptionsForm.vue'
import SizeExact from './SizeExact.vue'
import SizePresets from './SizePresets.vue'

const props = defineProps<{
  pending: Pending
  /** Its place on the wide grid. */
  cell?: Cell
  /** Its options as the dashboard holds them now. */
  options: Options
  /** Every widget of the draft, to tell a copy of the same view. */
  widgets: PlacedWidget[]
  /** What the pin's tool said about its view. */
  facts: Fact[]
}>()

const emit = defineEmits<{
  update: [options: Options]
  resize: [size: Size]
  nudge: [dx: number, dy: number]
}>()

const tab = defineModel<string>('tab', { required: true })

const { t } = useMessages()

const copy = () => JSON.parse(JSON.stringify(props.options)) as Options
const local = ref<Options>(copy())
watch(
  () => props.pending.id,
  () => (local.value = copy()),
)

function change(options: Options) {
  local.value = options
  emit('update', options)
}

const exclude = computed(() => props.pending.origin?.fixed ?? [])
const fieldsOf = (part: 'basic' | 'advanced') =>
  editableFields(props.pending.schema, local.value, {
    part,
    exclude: exclude.value,
  })
const basic = computed(() => fieldsOf('basic'))
const advanced = computed(() => fieldsOf('advanced'))

const copied = computed(
  () => !!props.pending.origin && hasCopy(props.widgets, props.pending.id),
)
const filledFrom = computed(() => {
  if (!props.pending.given) return ''
  const { origin } = props.pending
  return origin
    ? t('dashboard.rail.filledFromTool', {
        tool: t(`dashboard.pin.tools.${origin.tool}` as MessageKey),
      })
    : t('dashboard.rail.filledFromStore')
})
const tabs = computed(() => [
  { value: 'basics', label: t('dashboard.rail.basics') },
  { value: 'advanced', label: t('dashboard.rail.advanced') },
])
</script>

<template>
  <!-- The tab list stays in view while a long panel scrolls under it. -->
  <Tabs
    v-model="tab"
    :tabs="tabs"
    :label="t('dashboard.rail.settings')"
    class="[&_[role=tablist]]:bg-surface [&_[role=tablist]]:sticky [&_[role=tablist]]:-top-4 [&_[role=tablist]]:z-10 [&_[role=tablist]]:-mx-4 [&_[role=tablist]]:px-4"
  >
    <template #basics>
      <div class="flex flex-col gap-5">
        <InlineNotice v-if="copied" tone="sunken">{{
          t('dashboard.rail.copy')
        }}</InlineNotice>
        <SizePresets
          v-if="cell"
          :manifest="pending.manifest"
          :cell="cell"
          @resize="(size) => emit('resize', size)"
        />
        <section
          v-if="basic.length"
          class="flex flex-col gap-3"
          aria-labelledby="draft-options"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="draft-options" class="text-body font-bold">
              {{ t('dashboard.rail.options') }}
            </h3>
            <span v-if="filledFrom" class="text-body-sm text-ink-muted">{{
              filledFrom
            }}</span>
          </div>
          <OptionsForm
            :model-value="local"
            :schema="pending.schema"
            part="basic"
            :exclude="exclude"
            @update:model-value="change"
          />
        </section>
      </div>
    </template>
    <template #advanced>
      <div class="flex flex-col gap-6">
        <SizeExact
          v-if="cell"
          :manifest="pending.manifest"
          :cell="cell"
          @resize="(size) => emit('resize', size)"
          @nudge="(dx, dy) => emit('nudge', dx, dy)"
        />
        <section
          v-if="advanced.length"
          class="flex flex-col gap-3"
          aria-labelledby="draft-more"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="draft-more" class="text-body font-bold">
              {{ t('dashboard.rail.moreOptions') }}
            </h3>
            <span v-if="filledFrom" class="text-body-sm text-ink-muted">{{
              filledFrom
            }}</span>
          </div>
          <OptionsForm
            :model-value="local"
            :schema="pending.schema"
            part="advanced"
            :exclude="exclude"
            @update:model-value="change"
          />
        </section>
        <AboutWidget :pending="pending" :facts="facts" />
      </div>
    </template>
  </Tabs>
</template>
