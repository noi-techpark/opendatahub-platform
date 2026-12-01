<script setup lang="ts">
import { Eye } from '@lucide/vue'
import { Alert, Button, Tag } from 'opendatahub-vue-design'
import type { Options } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watch } from 'vue'
import type { Pending } from '../../composables/use-add-flow.ts'
import { useManifestText } from '../../composables/use-manifest-text.ts'
import { hasOptions } from '../../dashboard/manifests.ts'
import type { Cell, Size } from '../../dashboard/types.ts'
import OptionsForm from './OptionsForm.vue'
import RiskyTag from './RiskyTag.vue'
import SizeControl from './SizeControl.vue'

const props = defineProps<{
  pending: Pending
  /** Its place on the wide grid. */
  cell?: Cell
  /** Its options as the dashboard holds them now. */
  options: Options
}>()

const emit = defineEmits<{
  update: [options: Options]
  resize: [size: Size]
  nudge: [dx: number, dy: number]
  show: []
}>()

const { t } = useMessages()
const text = useManifestText()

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

const store = computed(() => props.pending.store)
const title = computed(() =>
  store.value ? store.value.ref.title : text.title(props.pending.manifest),
)
const description = computed(() =>
  store.value ? '' : text.description(props.pending.manifest),
)
const configurable = computed(() =>
  store.value
    ? Object.keys(props.pending.schema.properties).length > 0
    : hasOptions(props.pending.manifest),
)
const by = computed(() =>
  store.value && store.value.publisher
    ? t('dashboard.risky.by', {
        publisher: store.value.publisher,
        version: store.value.ref.version,
      })
    : t('dashboard.risky.byUnknown', {
        version: store.value?.ref.version ?? '',
      }),
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-heading">{{ title }}</h3>
        <RiskyTag v-if="store" />
        <Tag v-else tone="success">{{ t('dashboard.rail.curated') }}</Tag>
      </div>
      <p v-if="description" class="text-body text-ink-muted mt-2">
        {{ description }}
      </p>
    </div>

    <div
      v-if="cell"
      class="rounded-control bg-surface-sunken flex flex-wrap items-center justify-between gap-2 p-3"
      data-testid="draft-position"
    >
      <p class="text-body-sm">
        <strong>{{ t('dashboard.rail.where') }}</strong>
        {{
          t('dashboard.rail.position', {
            row: cell.y + 1,
            column: cell.x + 1,
            w: cell.w,
            h: cell.h,
          })
        }}
      </p>
      <Button variant="ghost" size="sm" @click="emit('show')">
        <template #leading><Eye class="size-4" aria-hidden="true" /></template>
        {{ t('dashboard.rail.show') }}
      </Button>
    </div>

    <Alert v-if="pending.prefilled" tone="success">
      {{ t('dashboard.rail.prefilled') }}
    </Alert>
    <Alert v-if="store" tone="warning" :title="t('dashboard.risky.label')">
      {{ t('dashboard.risky.why') }} {{ by }}
    </Alert>

    <SizeControl
      v-if="cell"
      :manifest="pending.manifest"
      :cell="cell"
      @resize="(size) => emit('resize', size)"
      @nudge="(dx, dy) => emit('nudge', dx, dy)"
    />

    <OptionsForm
      v-if="configurable"
      :model-value="local"
      :schema="pending.schema"
      @update:model-value="change"
    />
  </div>
</template>
