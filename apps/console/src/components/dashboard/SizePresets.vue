<script setup lang="ts">
import { SegmentedControl } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { presetOf, presetSizes, sizePresets } from '../../dashboard/sizes.ts'
import type { SizePreset } from '../../dashboard/sizes.ts'
import type { Cell, Size, WidgetManifest } from '../../dashboard/types.ts'
import { fieldLabelClass } from '../../ui/classes.ts'

const props = defineProps<{
  manifest: WidgetManifest
  cell: Cell
}>()

const emit = defineEmits<{
  resize: [size: Size]
}>()

const { t } = useMessages()

const presets = computed(() => presetSizes(props.manifest))
const preset = computed(() => presetOf(props.cell, presets.value) ?? '')
const options = computed(() =>
  sizePresets.map((name) => ({
    value: name,
    label: t(`dashboard.rail.${name}`),
  })),
)

function choose(name: string | undefined) {
  const size = name ? presets.value[name as SizePreset] : undefined
  if (size) emit('resize', size)
}
</script>

<template>
  <fieldset class="flex flex-col gap-2">
    <legend :class="[fieldLabelClass, 'mb-2']">
      {{ t('dashboard.rail.size') }}
    </legend>
    <SegmentedControl
      :model-value="preset"
      :options="options"
      :aria-label="t('dashboard.rail.size')"
      size="sm"
      @update:model-value="choose"
    />
    <p class="text-body-sm text-ink-muted">
      {{
        preset
          ? t('dashboard.rail.sizeHint')
          : t('dashboard.rail.sizeCustom', { w: cell.w, h: cell.h })
      }}
    </p>
  </fieldset>
</template>
