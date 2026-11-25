<script setup lang="ts">
import { SegmentedControl } from '@odh/design-system'
import { computed } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'

const props = defineProps<{
  label: string
  views: { id: string; label: string; to: RouteLocationRaw }[]
  active: string
}>()

const router = useRouter()
const options = computed(() =>
  props.views.map((view) => ({ value: view.id, label: view.label })),
)

function choose(id: string | undefined) {
  const view = props.views.find((item) => item.id === id)
  if (view && view.id !== props.active) void router.replace(view.to)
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
