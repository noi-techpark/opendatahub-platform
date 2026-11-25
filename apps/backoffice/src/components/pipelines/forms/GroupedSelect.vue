<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'

export interface GroupedOption {
  value: string
  label: string
}

export interface OptionGroup {
  key: string
  label: string
  options: GroupedOption[]
}

// The design system's Select has no option groups, which the long lists of step types and
// references need; this one looks the same and keeps the native control.
defineProps<{
  id: string
  modelValue: string
  groups: OptionGroup[]
  // Options before the groups, such as an empty choice or a value that is no longer offered.
  options?: GroupedOption[]
  invalid?: boolean
  describedby?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div
    :class="[
      'rounded-control bg-surface text-ink relative flex h-9 w-full items-center border px-2.5',
      'has-[:focus-visible]:outline-focus has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
      invalid ? 'border-danger' : 'border-line',
    ]"
  >
    <select
      :id="id"
      :value="modelValue"
      :aria-invalid="invalid ? true : undefined"
      :aria-describedby="describedby"
      class="text-body h-full min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent pr-6 outline-none"
      @change="
        emit('update:modelValue', ($event.target as HTMLSelectElement).value)
      "
    >
      <option v-for="item in options" :key="item.value" :value="item.value">
        {{ item.label }}
      </option>
      <optgroup v-for="group in groups" :key="group.key" :label="group.label">
        <option
          v-for="item in group.options"
          :key="item.value"
          :value="item.value"
        >
          {{ item.label }}
        </option>
      </optgroup>
    </select>
    <ChevronDown
      class="text-ink-muted pointer-events-none absolute right-3 size-4"
      aria-hidden="true"
    />
  </div>
</template>
