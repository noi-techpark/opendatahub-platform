<script setup lang="ts">
import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import {
  localized,
  validBbox,
  type Distribution,
} from '@opendatahub/catalog-ui'
import { useLiveLayers } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLiveExtent } from '../../composables/use-live-extent.ts'
import { useMapUrl } from '../../composables/use-map-url.ts'
import { layerColor } from '../map/layer-colors.ts'
import LiveFeedStatus from '../map/LiveFeedStatus.vue'
import PreviewMap from '../map/PreviewMap.vue'
import { liveSpec, previewLayer } from '../map/preview-layers.ts'
import UrlOverflow from '../UrlOverflow.vue'

const props = defineProps<{ distribution: Distribution }>()

const { t } = useMessages()
const { lang } = useContentLanguage()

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
  return [
    previewLayer(
      { id: props.distribution.id, title: title.value, preview },
      look,
      href.value,
    ),
  ]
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
    <PreviewMap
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
