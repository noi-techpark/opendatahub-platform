<script setup lang="ts">
import { Button, Checkbox, focusRing, TextInput } from 'opendatahub-vue-design'
import { computed } from 'vue'
import { queryMaxLength } from './map-url.ts'
import { fill } from './text.ts'
import type { MapText } from './text.ts'
import type { RailRow, RailState } from './use-map-data.ts'

const props = defineProps<{
  rows: RailRow[]
  state: RailState
  text: MapText
  active: number
  note: string
}>()

const query = defineModel<string>('query', { default: '' })

const emit = defineEmits<{
  toggle: [id: string]
  retry: []
  hide: []
}>()

const categoryName = (category: string) =>
  category in props.text.categories
    ? props.text.categories[category as keyof MapText['categories']]
    : category

function matches(row: RailRow, needle: string) {
  return (
    row.title.toLowerCase().includes(needle) ||
    categoryName(row.category).toLowerCase().includes(needle)
  )
}

const shown = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return props.rows
  return props.rows.flatMap((row) => {
    const children = row.children.filter((child) => matches(child, needle))
    return matches(row, needle) || children.length > 0
      ? [{ ...row, children: matches(row, needle) ? row.children : children }]
      : []
  })
})

const summary = computed(() => {
  if (props.state === 'loading') return props.text.rail.loading
  if (props.state === 'error') return props.text.rail.failed
  if (shown.value.length === 0) return props.text.rail.noMatch
  return fill(props.text.rail.shown, {
    active: props.active,
    total: props.rows.length,
  })
})

const distributionsLine = (row: RailRow) =>
  fill(
    row.children.length === 1
      ? props.text.rail.distributionsOne
      : props.text.rail.distributions,
    { count: row.children.length, shown: row.onMap },
  )

const swatch = (row: RailRow) => ({
  background: row.color ? `rgb(var(--color-${row.color}))` : undefined,
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
      <h2 class="text-ui font-bold">{{ text.rail.title }}</h2>
      <button
        type="button"
        :class="['text-body-sm underline underline-offset-2', focusRing]"
        @click="emit('hide')"
      >
        {{ text.rail.hide }}
      </button>
    </div>
    <div class="px-3 pb-2">
      <TextInput
        v-model="query"
        type="search"
        :label="text.rail.search"
        hide-label
        :placeholder="text.rail.search"
        autocomplete="off"
        :maxlength="queryMaxLength"
      />
    </div>
    <ul class="min-h-0 flex-1 overflow-auto px-2">
      <li v-for="row in shown" :key="row.id" :data-row="row.id">
        <Checkbox
          :model-value="row.on"
          :label="row.title"
          :description="row.live ? text.rail.live : categoryName(row.category)"
          :emphasize-checked="false"
          @update:model-value="emit('toggle', row.id)"
        >
          <template #icon>
            <span
              class="border-ink text-ink flex size-4 items-center justify-center rounded-full border text-[9px] font-bold leading-none"
              :style="swatch(row)"
              >{{ row.initial }}</span
            >
          </template>
        </Checkbox>
        <ul
          v-if="row.parts.length > 0 && row.on"
          :aria-label="fill(text.rail.partsOf, { title: row.title })"
          class="border-line mb-1 ml-6 border-l pl-2"
        >
          <li v-for="part in row.parts" :key="part.id" :data-row="part.id">
            <Checkbox
              :model-value="part.on"
              :label="part.title"
              :emphasize-checked="false"
              @update:model-value="emit('toggle', part.id)"
            >
              <template #icon>
                <span
                  class="border-ink text-ink flex size-4 items-center justify-center rounded-full border text-[9px] font-bold leading-none"
                  :style="swatch(part)"
                  >{{ part.initial }}</span
                >
              </template>
            </Checkbox>
          </li>
        </ul>
        <div
          v-if="row.children.some((child) => row.on || child.on)"
          class="border-line mb-1 ml-6 border-l pl-2"
        >
          <p class="text-caption text-ink-muted py-1">
            {{ distributionsLine(row) }}
          </p>
          <ul
            :aria-label="
              fill(text.rail.distributionsOf, { dataset: row.title })
            "
          >
            <li
              v-for="child in row.children"
              :key="child.id"
              :data-row="child.id"
              class="flex items-start justify-between gap-2"
            >
              <Checkbox
                v-if="child.control === 'switch'"
                :model-value="child.on"
                :label="child.title"
                :description="child.live ? text.rail.live : undefined"
                :emphasize-checked="false"
                @update:model-value="emit('toggle', child.id)"
              >
                <template #icon>
                  <span
                    class="border-ink text-ink flex size-4 items-center justify-center rounded-full border text-[9px] font-bold leading-none"
                    :style="swatch(child)"
                    >{{ child.initial }}</span
                  >
                </template>
              </Checkbox>
              <div v-else class="text-body-sm min-w-0 flex-1 py-1.5">
                <p>{{ child.title }}</p>
                <p class="text-caption text-ink-muted">
                  {{
                    child.control === 'with-dataset'
                      ? text.rail.withDataset
                      : text.rail.notOnMap
                  }}
                </p>
              </div>
              <a
                v-if="child.href"
                :href="child.href"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="fill(text.rail.openPageOf, { title: child.title })"
                :class="[
                  'text-caption shrink-0 whitespace-nowrap py-1.5 underline underline-offset-2',
                  focusRing,
                ]"
                >{{ text.rail.openPage }}</a
              >
            </li>
          </ul>
        </div>
      </li>
    </ul>
    <div class="border-line text-body-sm border-t px-3 py-2" aria-live="polite">
      <p>{{ summary }}</p>
      <p v-if="note" class="text-ink-muted">{{ note }}</p>
      <Button
        v-if="state === 'error'"
        size="xs"
        variant="ghost"
        @click="emit('retry')"
      >
        {{ text.rail.retry }}
      </Button>
    </div>
  </div>
</template>
