<script setup lang="ts">
import { SlidersHorizontal } from '@lucide/vue'
import {
  Button,
  Drawer,
  InlineNotice,
  useMediaQuery,
} from 'opendatahub-vue-design'
import {
  MapLayerList,
  type MapLayerEntry,
  type MapLayerSpec,
} from 'opendatahub-vue-design/map'
import {
  entryBase,
  labelIn,
  layerColor,
  layerInitial,
  liveCandidates,
  previewCandidates,
  previewLayers,
  sortDistributions,
  validBbox,
  type Dataset,
} from '@opendatahub/catalog-ui'
import { useDistributions, useLiveLayers } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useEntryTitles } from '../../composables/use-entry-titles.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { useLiveExtent } from '../../composables/use-live-extent.ts'
import { useMapUrl } from '../../composables/use-map-url.ts'
import PreviewMap from '../map/PreviewMap.vue'
import LiveFeedStatus from '../map/LiveFeedStatus.vue'
import {
  liveSpec,
  tileLayers,
  type PreviewLayerMeta,
} from '../map/preview-layers.ts'
import UrlOverflow from '../UrlOverflow.vue'

const props = defineProps<{ dataset: Dataset; title: string }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()
const entryTitles = useEntryTitles()

const ids = computed(() =>
  sortDistributions(
    previewCandidates(props.dataset.distributions),
    lang.value,
  ).map((item) => item.id),
)
const reads = useDistributions(ids)
const layers = computed(() =>
  previewLayers(
    reads.value.flatMap((read) => (read.data ? [read.data] : [])),
    lang.value,
  ),
)
const pending = computed(() => reads.value.some((read) => read.isPending))
const failed = computed(() => reads.value.some((read) => read.isError))
// The map waits for the first answer only; the rest join the rail as they come.
const waiting = computed(() => pending.value && specs.value.length === 0)

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`
// A distribution keeps its colour while the others arrive.
const position = (id: string) => ids.value.indexOf(id)

const tileSpecs = computed<MapLayerSpec[]>(() =>
  layers.value.flatMap((layer) =>
    tileLayers(layer, position(layer.id), href(layer.id), entryTitles.value),
  ),
)

// Read from the summaries, which say all a feed needs, so they are there at once and take the colours after the tiles.
const vehicles = computed(() =>
  sortDistributions(liveCandidates(props.dataset.distributions), lang.value)
    .map((item, index) => {
      const place = ids.value.length + index
      const look = { color: layerColor(place), initial: layerInitial(place) }
      const made = liveSpec(
        item,
        labelIn(item.title, lang.value) ?? item.id,
        look,
        href(item.id),
      )
      return made ? { ...made, look, nature: item.nature } : undefined
    })
    .filter((entry) => entry !== undefined),
)
const specs = computed<MapLayerSpec[]>(() => [
  ...tileSpecs.value,
  ...vehicles.value.map((entry) => entry.spec),
])

// The dataset's own map is the fallback when no distribution's tiles can be read.
const whole = computed<MapLayerSpec[]>(() =>
  props.dataset.preview
    ? tileLayers(
        {
          id: props.dataset.id,
          title: props.title,
          preview: props.dataset.preview,
          bbox: bbox.value,
        },
        0,
        `/datasets/${encodeURIComponent(props.dataset.id)}`,
        entryTitles.value,
      )
    : [],
)

// Until every distribution has answered, a layer not yet loaded still counts as one the map has.
const { binding, map, overflow } = useMapUrl(
  () =>
    pending.value
      ? [...ids.value, ...vehicles.value.map((entry) => entry.spec.id)]
      : specs.value.map((layer) => layer.id),
  validBbox(props.dataset.bbox) || vehicles.value.length > 0,
)

// Every distribution is on until the person turns one off, which is what an absent `layers` says.
const on = computed({
  get: () => binding.visible.value ?? specs.value.map((layer) => layer.id),
  set: (value: string[]) => {
    if (!pending.value) binding.visible.value = value
  },
})

// Only the vehicle feeds that are on are read; one the person turns off stops being polled.
const live = useLiveLayers({
  layers: specs,
  feeds: () =>
    vehicles.value
      .filter((entry) => on.value.includes(entry.spec.id))
      .map((entry) => entry.feed),
})
// Without an extent of its own the dataset's map frames the first vehicles it reads.
const liveExtent = useLiveExtent(
  live.positions,
  () => !validBbox(props.dataset.bbox),
)
const bbox = computed(() =>
  validBbox(props.dataset.bbox) ? props.dataset.bbox : liveExtent.value,
)

// The rail has no disabled state of its own: its checkboxes leave the tab order and the pointer while layers load.

const natureOf = (id: string) =>
  layers.value.find((layer) => layer.id === entryBase(id))?.nature

/** A layer of its own is named by its distribution; a routes or stops entry by what it draws, under the distribution's name. */
function railLayer(spec: MapLayerSpec): MapLayerEntry {
  const { sourceTitle } = spec.meta as PreviewLayerMeta
  const nature = natureOf(spec.id)
  return {
    id: spec.id,
    label: spec.title,
    description:
      spec.title === sourceTitle
        ? nature && labels.nature(nature)
        : sourceTitle,
    color: spec.color ?? layerColor(0),
    initial: spec.initial,
    marker: spec.marker,
  }
}

const rail = computed<MapLayerEntry[]>(() => [
  ...tileSpecs.value.map(railLayer),
  ...vehicles.value.map(({ spec, look, nature }) => ({
    id: spec.id,
    label: spec.title,
    description: labels.nature(nature),
    ...look,
  })),
])

// Only what the map draws is a layer; a distribution with no places to draw is not on this tab.
const railSummary = computed(() =>
  t('discovery.map.layersOn', {
    shown: rail.value.filter((entry) => on.value.includes(entry.id)).length,
    count: rail.value.length,
  }),
)

// The rail sits beside the map where there is room; below that the layers are one tap away in a sheet.
const beside = useMediaQuery('(min-width: 1024px)')
const sheetOpen = ref(false)
</script>

<template>
  <section>
    <h2 class="sr-only">{{ t('discovery.map.title') }}</h2>
    <p
      v-if="waiting"
      class="text-ink-muted motion-safe:animate-pulse"
      role="status"
    >
      {{ t('discovery.map.loading') }}
    </p>
    <template v-else>
      <InlineNotice v-if="failed && !pending" class="mb-4">
        {{ t('discovery.map.someFailed') }}
      </InlineNotice>
      <p
        v-else-if="pending"
        class="text-body-sm text-ink-muted mb-3 motion-safe:animate-pulse"
        role="status"
      >
        {{ t('discovery.map.loadingMore') }}
      </p>
      <UrlOverflow :overflow="overflow" class="mb-4" />
      <div
        v-if="specs.length"
        :class="[
          'grid gap-3',
          beside && 'grid-cols-[280px_minmax(0,1fr)] gap-4',
        ]"
      >
        <!-- One map in the same place at every width: only what is beside it changes, so it is never built again. -->
        <div v-if="beside" class="relative min-w-0">
          <MapLayerList
            v-model:selected="on"
            :inert="pending"
            :aria-busy="pending"
            :class="[
              'border-line bg-surface rounded-control absolute inset-0 border p-4',
              pending && 'opacity-60',
            ]"
            :layers="rail"
            :summary="railSummary"
            :title="t('discovery.map.layersTitle')"
            :all-label="t('discovery.map.showAll')"
            :clear-label="t('discovery.map.hideAll')"
            :filter-label="t('discovery.map.filterLayers')"
            :no-match-label="t('discovery.map.noLayerMatches')"
          />
        </div>
        <PreviewMap
          ref="map"
          v-model:visible="binding.visible.value"
          v-model:selected="binding.selected.value"
          :layers="live.mapLayers.value"
          :bbox="bbox"
          :initial="binding.initial"
          :feature-style="live.featureStyle"
          :show-legend="false"
          :label="t('discovery.map.datasetLabel')"
          show-source
          @state="binding.onState"
          @ready="binding.onReady"
          @error="binding.onError"
        >
          <template #status>
            <LiveFeedStatus
              :lines="live.lines.value"
              :now="live.now.value"
              @refresh="live.refresh($event)"
            />
          </template>
        </PreviewMap>
        <div v-if="!beside" class="flex items-center justify-between gap-3">
          <p class="text-body-sm" aria-live="polite">{{ railSummary }}</p>
          <Button aria-haspopup="dialog" @click="sheetOpen = true">
            <template #leading>
              <SlidersHorizontal class="size-4" aria-hidden="true" />
            </template>
            {{ t('discovery.map.openLayers') }}
          </Button>
        </div>
        <Drawer
          v-if="!beside"
          v-model:open="sheetOpen"
          side="bottom"
          :title="t('discovery.map.layersTitle')"
          :close-label="t('common.close')"
        >
          <div class="p-4" :inert="pending">
            <MapLayerList
              v-model:selected="on"
              :layers="rail"
              :summary="railSummary"
              :title="t('discovery.map.layersTitle')"
              :all-label="t('discovery.map.showAll')"
              :clear-label="t('discovery.map.hideAll')"
              :filter-label="t('discovery.map.filterLayers')"
              :no-match-label="t('discovery.map.noLayerMatches')"
              class="[&>legend]:sr-only"
            />
          </div>
          <template #footer>
            <Button variant="primary" block @click="sheetOpen = false">
              {{ t('discovery.map.layersDone') }}
            </Button>
          </template>
        </Drawer>
      </div>
      <PreviewMap
        v-else
        ref="map"
        v-model:selected="binding.selected.value"
        :layers="whole"
        :bbox="bbox"
        :initial="binding.initial"
        :label="t('discovery.map.datasetLabel')"
        @state="binding.onState"
        @ready="binding.onReady"
        @error="binding.onError"
      />
    </template>
  </section>
</template>
