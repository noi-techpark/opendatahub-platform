<script setup lang="ts">
import type { MapLayerSpec } from 'opendatahub-vue-design/map'
import {
  localized,
  validBbox,
  type Distribution,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useMapUrl } from '../../composables/use-map-url.ts'
import { layerColor } from '../map/layer-colors.ts'
import PreviewMap from '../map/PreviewMap.vue'
import { previewLayer } from '../map/preview-layers.ts'
import UrlOverflow from '../UrlOverflow.vue'

const props = defineProps<{ distribution: Distribution }>()

const { t } = useMessages()
const { lang } = useContentLanguage()

const layers = computed<MapLayerSpec[]>(() => {
  const preview = props.distribution.enhancement.preview
  if (!preview) return []
  return [
    previewLayer(
      {
        id: props.distribution.id,
        title: localized(props.distribution.detail, lang.value).title,
        preview,
      },
      { color: layerColor(0) },
      `/distributions/${encodeURIComponent(props.distribution.id)}`,
    ),
  ]
})
const bbox = computed(() =>
  validBbox(props.distribution.enhancement.bbox)
    ? props.distribution.enhancement.bbox
    : undefined,
)

const { binding, map, overflow } = useMapUrl(
  () => layers.value.map((layer) => layer.id),
  bbox.value !== undefined,
)
</script>

<template>
  <section>
    <h2 class="sr-only">{{ t('discovery.map.title') }}</h2>
    <UrlOverflow :overflow="overflow" class="mb-4" />
    <PreviewMap
      ref="map"
      v-model:selected="binding.selected.value"
      :layers="layers"
      :bbox="bbox"
      :initial="binding.initial"
      :label="t('discovery.map.distributionLabel')"
      @state="binding.onState"
      @ready="binding.onReady"
      @error="binding.onError"
    />
  </section>
</template>
