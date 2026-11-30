<script setup lang="ts">
import { Tag } from 'opendatahub-vue-design'
import type { MapLayerFeature, MapLayerSpec } from 'opendatahub-vue-design/map'
import { featureRows } from '@opendatahub/catalog-ui'
import type { DetailAction } from '@opendatahub/catalog-ui'
import { computed, useId } from 'vue'
import ActionLink from './ActionLink.vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'

const props = defineProps<{
  record: MapLayerFeature
  layer: MapLayerSpec | undefined
  datasetTitle: string | undefined
  /** The distribution the record belongs to, when the layer draws only a part of it. */
  sourceTitle: string | undefined
  /** What can be done with the record, in the order they are shown. */
  actions: DetailAction[]
  text: MapText
}>()

const emit = defineEmits<{
  navigate: [action: DetailAction, event: MouseEvent]
}>()

const headingId = useId()
const rows = computed(() => featureRows(props.record.properties))
const swatch = computed(() =>
  props.layer?.color ? `rgb(var(--color-${props.layer.color}))` : undefined,
)
const belongsTo = computed(() =>
  props.layer && props.datasetTitle
    ? fill(props.text.detail.belongsTo, {
        dataset: props.datasetTitle,
        distribution: props.sourceTitle ?? props.layer.title,
      })
    : '',
)
</script>

<template>
  <div class="flex flex-col gap-2" :aria-labelledby="headingId">
    <p v-if="layer" class="text-body-sm flex items-center gap-2 font-bold">
      <span
        class="border-ink flex size-4 items-center justify-center rounded-full border text-[9px] leading-none"
        :style="{ background: swatch }"
        aria-hidden="true"
        >{{ layer.initial }}</span
      >
      {{ layer.title }}
    </p>
    <h3 :id="headingId" class="text-body-lg font-bold" :lang="record.titleLang">
      {{ record.title }}
    </h3>
    <p v-if="belongsTo" class="text-body-sm text-ink-muted">{{ belongsTo }}</p>
    <p
      v-if="
        record.kind && record.kind !== layer?.id && record.kind !== layer?.kind
      "
      class="flex"
    >
      <Tag>{{ record.kind }}</Tag>
    </p>
    <dl class="text-body-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <dt class="text-ink-muted">{{ text.detail.id }}</dt>
      <dd class="break-words">{{ record.id }}</dd>
      <template v-for="row in rows" :key="row.key">
        <template v-if="row.key !== 'id'">
          <dt class="text-ink-muted">{{ row.label }}</dt>
          <dd class="break-words">{{ row.value }}</dd>
        </template>
      </template>
    </dl>
    <ul
      v-if="actions.length"
      class="mt-1 flex flex-col gap-1.5"
      :aria-label="text.detail.actions"
    >
      <li v-for="action in actions" :key="action.kind + action.href">
        <ActionLink
          :action="action"
          @navigate="(a, e) => emit('navigate', a, e)"
        />
      </li>
    </ul>
  </div>
</template>
