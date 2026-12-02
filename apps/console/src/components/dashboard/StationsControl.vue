<script setup lang="ts">
import { Button, FormField, TextInput } from 'opendatahub-vue-design'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useAppContext } from '../../context.ts'
import { createStationFinder } from '../../dashboard/stations.ts'
import type { Station } from '@opendatahub/widgets/core'

const props = defineProps<{
  label: string
  hint?: string
  max: number
  stationType: string
}>()

const model = defineModel<string[]>({ required: true })

const { t } = useMessages()
const { config } = useAppContext()
// Shown only for the chart, which the console offers only where the environment names this API.
const finder = createStationFinder(config.timeseriesApiUrl ?? '')

const query = ref('')
const found = ref<Station[]>([])
const names = ref(new Map<string, string>())
const state = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

async function search() {
  const mine = ++generation
  state.value = 'loading'
  try {
    const stations = await finder.search(props.stationType, query.value)
    if (mine !== generation) return
    found.value = stations
    for (const station of stations)
      names.value.set(station.scode, station.sname)
    state.value = 'ready'
  } catch {
    if (mine === generation) state.value = 'error'
  }
}

watch(
  () => props.stationType,
  async () => {
    found.value = []
    clearTimeout(timer)
    try {
      names.value = await finder.names(props.stationType)
    } catch {
      names.value = new Map()
    }
    void search()
  },
  { immediate: true },
)

watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(() => void search(), 250)
})
onBeforeUnmount(() => clearTimeout(timer))

const nameOf = (code: string) => names.value.get(code) ?? code
const atMax = computed(() => model.value.length >= props.max)
const hintText = computed(() =>
  [
    props.hint,
    t('dashboard.options.selected', {
      count: model.value.length,
      max: props.max,
    }),
  ]
    .filter(Boolean)
    .join(' '),
)

const add = (code: string) => {
  if (!atMax.value && !model.value.includes(code)) {
    model.value = [...model.value, code]
  }
}
const remove = (code: string) => {
  model.value = model.value.filter((entry) => entry !== code)
}
</script>

<template>
  <FormField :label="label" :hint="hintText" group>
    <div class="flex flex-col gap-3">
      <ul
        v-if="model.length > 0"
        :aria-label="t('dashboard.options.stationsChosen')"
        class="flex flex-col gap-1"
      >
        <li
          v-for="code in model"
          :key="code"
          class="rounded-control border-line flex items-center justify-between gap-2 border px-3 py-1.5"
        >
          <span class="text-body truncate">{{ nameOf(code) }}</span>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="
              t('dashboard.options.stationsRemove', { name: nameOf(code) })
            "
            @click="remove(code)"
          >
            {{ t('dashboard.options.removeShort') }}
          </Button>
        </li>
      </ul>
      <p v-else class="text-body-sm text-ink-muted">
        {{ t('dashboard.options.stationsNone') }}
      </p>

      <TextInput
        v-model="query"
        type="search"
        :aria-label="t('dashboard.options.stationsSearch')"
        :placeholder="t('dashboard.options.stationsSearch')"
      />
      <p
        v-if="state === 'loading'"
        class="text-body-sm text-ink-muted"
        role="status"
      >
        {{ t('dashboard.options.stationsLoading') }}
      </p>
      <p
        v-else-if="state === 'error'"
        class="text-body-sm text-danger"
        role="alert"
      >
        {{ t('dashboard.options.stationsFailed') }}
      </p>
      <p v-else-if="found.length === 0" class="text-body-sm text-ink-muted">
        {{ t('dashboard.options.stationsEmpty') }}
      </p>
      <ul v-else class="grid gap-1 sm:grid-cols-2">
        <li v-for="station in found" :key="station.scode">
          <Button
            variant="secondary"
            size="sm"
            block
            :disabled="atMax || model.includes(station.scode)"
            :aria-label="
              t('dashboard.options.stationsAdd', { name: station.sname })
            "
            @click="add(station.scode)"
          >
            <span class="truncate">{{ station.sname }}</span>
          </Button>
        </li>
      </ul>
    </div>
  </FormField>
</template>
