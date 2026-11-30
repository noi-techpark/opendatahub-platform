<script setup lang="ts">
import {
  MapLayerRail,
  type MapLayerEntry,
  type MapLayerSpec,
} from 'opendatahub-vue-design/map'
import {
  layerColor,
  localized,
  validBbox,
  type Distribution,
} from '@opendatahub/catalog-ui'
import { useLiveLayers } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useEntryTitles } from '../../composables/use-entry-titles.ts'
import { useLiveExtent } from '../../composables/use-live-extent.ts'
import { useMapUrl } from '../../composables/use-map-url.ts'
import LiveFeedStatus from '../map/LiveFeedStatus.vue'
import PreviewMap from '../map/PreviewMap.vue'
import { liveSpec, tileLayers } from '../map/preview-layers.ts'
import UrlOverflow from '../UrlOverflow.vue'

const props = defineProps<{ distribution: Distribution }>()

const { t } = useMessages()
const { lang } = useContentLanguage()
const entryTitles = useEntryTitles()

const href = computed(
  () => `/distributions/${encodeURIComponent(props.distribution.id)}`,
)
const title = computed(
  () => localized(props.distribution.detail, lang.value).title,
)
const look = { color: layerColor(0) }

// Tiles when the distribution has them, the positions of its vehicle feed otherwise.
const tiles = computed<MapLayerSpec[]>(() => {
  const preview = props.distribution.enhancement.preview
  if (!preview) return []
  return tileLayers(
    { id: props.distribution.id, title: title.value, preview },
    0,
    href.value,
    entryTitles.value,
  )
})
const vehicles = computed(() =>
  props.distribution.enhancement.preview
    ? undefined
    : liveSpec(props.distribution, title.value, look, href.value),
)
const layers = computed<MapLayerSpec[]>(() => [
  ...tiles.value,
  ...(vehicles.value ? [vehicles.value.spec] : []),
])

const { binding, map, overflow } = useMapUrl(
  () => layers.value.map((layer) => layer.id),
  validBbox(props.distribution.enhancement.bbox) ||
    vehicles.value !== undefined,
)

// A distribution drawn as routes and stops has a switch for each; one drawn as one layer has none to offer.
const switchable = computed(() => tiles.value.length > 1)
const rail = computed<MapLayerEntry[]>(() =>
  tiles.value.map((spec) => ({
    id: spec.id,
    label: spec.title,
    color: spec.color ?? look.color,
    initial: spec.initial,
    marker: spec.marker,
  })),
)
const on = computed({
  get: () => binding.visible.value ?? layers.value.map((layer) => layer.id),
  set: (value: string[]) => (binding.visible.value = value),
})

const live = useLiveLayers({
  layers,
  feeds: () => (vehicles.value ? [vehicles.value.feed] : []),
})
const liveExtent = useLiveExtent(live.positions, () => true)
const bbox = computed(() =>
  validBbox(props.distribution.enhancement.bbox)
    ? props.distribution.enhancement.bbox
    : liveExtent.value,
)
</script>

<template>
  <section>
    <h2 class="sr-only">{{ t('discovery.map.title') }}</h2>
    <UrlOverflow :overflow="overflow" class="mb-4" />
    <MapLayerRail
      v-if="switchable"
      v-model:selected="on"
      :layers="rail"
      :title="t('discovery.map.entriesTitle')"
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
        :label="t('discovery.map.distributionLabel')"
        @state="binding.onState"
        @ready="binding.onReady"
        @error="binding.onError"
      />
    </MapLayerRail>
    <PreviewMap
      v-else
      ref="map"
      v-model:selected="binding.selected.value"
      :layers="live.mapLayers.value"
      :bbox="bbox"
      :initial="binding.initial"
      :feature-style="live.featureStyle"
      :label="t('discovery.map.distributionLabel')"
      @state="binding.onState"
      @ready="binding.onReady"
      @error="binding.onError"
    >
      <template v-if="vehicles" #status>
        <LiveFeedStatus
          :lines="live.lines.value"
          :now="live.now.value"
          @refresh="live.refresh($event)"
        />
      </template>
    </PreviewMap>
  </section>
</template>
