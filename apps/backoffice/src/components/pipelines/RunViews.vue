<script setup lang="ts">
import { SegmentedControl } from 'opendatahub-vue-design'
import { computed } from 'vue'

const props = defineProps<{
  label: string
  views: { id: string; label: string }[]
  active: string
}>()

const emit = defineEmits<{ choose: [id: string] }>()
const options = computed(() =>
  props.views.map((view) => ({ value: view.id, label: view.label })),
)

function choose(id: string | undefined) {
  if (id && id !== props.active) emit('choose', id)
}
</script>

<template>
  <div>
    <SegmentedControl
      :model-value="active"
      :options="options"
      :aria-label="label"
      shape="pill"
      @update:model-value="choose"
    />
  </div>
</template>
