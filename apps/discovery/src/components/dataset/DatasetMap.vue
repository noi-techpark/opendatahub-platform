<script setup lang="ts">
import { InlineNotice } from 'opendatahub-vue-design'
import {
  MapLayerRail,
  type MapLayerEntry,
  type MapLayerSpec,
} from 'opendatahub-vue-design/map'
import {
  labelIn,
  liveCandidates,
  previewCandidates,
  previewLayers,
  sortDistributions,
  validBbox,
  type Dataset,
} from '@opendatahub/catalog-ui'
import { useDistributions, useLiveLayers } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref, watchEffect } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { useLiveExtent } from '../../composables/use-live-extent.ts'
import { useMapUrl } from '../../composables/use-map-url.ts'
import { layerColor, layerInitial } from '../map/layer-colors.ts'
import PreviewMap from '../map/PreviewMap.vue'
import LiveFeedStatus from '../map/LiveFeedStatus.vue'
import { liveSpec, previewLayer } from '../map/preview-layers.ts'
import UrlOverflow from '../UrlOverflow.vue'

const props = defineProps<{ dataset: Dataset; title: string }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const labels = useLabels()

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
  layers.value.map((layer) =>
    previewLayer(
      layer,
      {
        color: layerColor(position(layer.id)),
        initial: layerInitial(position(layer.id)),
      },
      href(layer.id),
    ),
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
    ? [
        previewLayer(
          {
            id: props.dataset.id,
            title: props.title,
            preview: props.dataset.preview,
            bbox: bbox.value,
          },
          { color: layerColor(0) },
          `/datasets/${encodeURIComponent(props.dataset.id)}`,
        ),
      ]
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
const railFrame = ref<{ $el: HTMLElement } | null>(null)
watchEffect(() => {
  const fieldset = railFrame.value?.$el.querySelector('fieldset')
  if (fieldset) fieldset.inert = pending.value
})

// The distributions the map cannot draw stay listed, so none is lost from the map.
const listed = computed<MapLayerEntry[]>(() => {
  if (pending.value) return []
  const drawn = new Set(specs.value.map((layer) => layer.id))
  return sortDistributions(props.dataset.distributions, lang.value)
    .filter((item) => item.lifecycle !== 'retired' && !drawn.has(item.id))
    .map((item) => ({
      kind: 'listed',
      id: item.id,
      label: labelIn(item.title, lang.value) ?? item.id,
      meta: item.id,
      note: t('discovery.map.notOnMap'),
      href: href(item.id),
      linkLabel: t('discovery.map.openPage'),
    }))
})

const rail = computed<MapLayerEntry[]>(() => [
  ...layers.value.map((layer) => ({
    id: layer.id,
    label: layer.title,
    description: labels.nature(layer.nature),
    color: layerColor(position(layer.id)),
    initial: layerInitial(position(layer.id)),
  })),
  ...vehicles.value.map(({ spec, look, nature }) => ({
    id: spec.id,
    label: spec.title,
    description: labels.nature(nature),
    ...look,
  })),
  ...listed.value,
])

const railSummary = computed(() => {
  const shown = specs.value.length
  const count = shown + listed.value.length
  return count === 1
    ? t('discovery.map.distributionsOne', { shown })
    : t('discovery.map.distributions', { count, shown })
})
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
      <MapLayerRail
        v-if="specs.length"
        ref="railFrame"
        v-model:selected="on"
        :aria-busy="pending"
        :class="
          pending && '[&_fieldset]:pointer-events-none [&_fieldset]:opacity-60'
        "
        :layers="rail"
        :summary="railSummary"
        :title="t('discovery.map.railTitle')"
        :all-label="t('discovery.map.showAll')"
        :clear-label="t('discovery.map.hideAll')"
      >
        <PreviewMap
          ref="map"
          v-model:visible="binding.visible.value"
          v-model:selected="binding.selected.value"
          :layers="live.mapLayers.value"
          :bbox="bbox"
          :initial="binding.initial"
          :feature-style="live.featureStyle"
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
      </MapLayerRail>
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
