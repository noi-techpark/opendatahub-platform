<script setup lang="ts">
import { focusRing } from 'opendatahub-vue-design'
import { nextTab } from '../engine.ts'

const props = defineProps<{
  label: string
  // Prefix of the element ids, so the caller can name the panel each tab controls.
  idBase: string
  tabs: { id: string; label: string }[]
}>()
const active = defineModel<string>({ required: true })

function onKey(event: KeyboardEvent, index: number) {
  const target = nextTab(event.key, index, props.tabs.length)
  if (target < 0) return
  event.preventDefault()
  const id = props.tabs[target]!.id
  active.value = id
  document.getElementById(`${props.idBase}-tab-${id}`)?.focus()
}
</script>

<template>
  <div
    role="tablist"
    :aria-label="label"
    class="border-line flex gap-x-8 overflow-x-auto border-b"
  >
    <button
      v-for="(tab, index) in tabs"
      :id="`${idBase}-tab-${tab.id}`"
      :key="tab.id"
      type="button"
      role="tab"
      :aria-selected="active === tab.id"
      :aria-controls="`${idBase}-panel-${tab.id}`"
      :tabindex="active === tab.id ? 0 : -1"
      class="text-ui -mb-px inline-flex min-h-9 shrink-0 items-center border-b-2 pb-2 pt-1"
      :class="[
        active === tab.id
          ? 'border-accent text-ink font-bold'
          : 'text-ink-muted hover:text-ink border-transparent',
        focusRing,
      ]"
      @click="active = tab.id"
      @keydown="onKey($event, index)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
