<script setup lang="ts">
import { Button, TextInput } from 'opendatahub-vue-design'
import type { MapInView } from 'opendatahub-vue-design/map'
import { computed, watch } from 'vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'

const props = defineProps<{
  /** What is in view now; the search reads it each time the field changes or the map moves. */
  places: MapInView[]
  /** The title of each layer by id, to tell places of the same name apart. */
  layerTitles: Record<string, string>
  text: MapText
}>()

const query = defineModel<string>('query', { default: '' })

const emit = defineEmits<{
  choose: [place: MapInView]
  highlight: [keys: string[]]
}>()

const matches = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return []
  return props.places
    .filter((place) => place.type !== 'cluster')
    .filter((place) => place.title.toLowerCase().includes(needle))
    .slice(0, 8)
})

watch(
  matches,
  (found) =>
    emit(
      'highlight',
      found.flatMap((place) => (place.key ? [place.key] : [])),
    ),
  { immediate: true },
)
</script>

<template>
  <div class="flex flex-col gap-2">
    <TextInput
      v-model="query"
      type="search"
      :label="text.search.label"
      hide-label
      :placeholder="text.search.placeholder"
      autocomplete="off"
    />
    <p v-if="query.trim()" class="text-body-sm text-ink-muted" role="status">
      {{
        matches.length
          ? fill(text.search.count, { count: matches.length })
          : text.search.none
      }}
    </p>
    <ul
      v-if="matches.length"
      :aria-label="text.search.results"
      class="divide-line max-h-40 divide-y overflow-auto"
    >
      <li
        v-for="place in matches"
        :key="place.key ?? `${place.layerId}:${place.title}`"
      >
        <Button size="sm" variant="ghost" block @click="emit('choose', place)">
          <span>{{ place.title }}</span>
          <span
            v-if="place.layerId && layerTitles[place.layerId]"
            class="text-ink-muted"
          >
            {{ ` ${layerTitles[place.layerId]}` }}
          </span>
        </Button>
      </li>
    </ul>
  </div>
</template>
