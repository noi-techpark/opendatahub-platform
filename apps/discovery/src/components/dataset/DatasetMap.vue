<script setup lang="ts">
import { InlineNotice } from '@odh/design-system'
import { MapLayerRail } from '@odh/design-system/map'
import {
  previewCandidates,
  previewLayers,
  sortDistributions,
  validBbox,
  type Dataset,
} from '@opendatahub/catalog-ui'
import { useDistributions } from '@opendatahub/catalog-ui/vue'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed, ref } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { useLabels } from '../../composables/use-labels.ts'
import { layerColor } from '../map/layer-colors.ts'
import PreviewMap, { type MapSource } from '../map/PreviewMap.vue'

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
const queries = useDistributions(ids)
const loading = computed(() => queries.value.some((query) => query.isPending))
const failed = computed(() => queries.value.some((query) => query.isError))
const layers = computed(() =>
  previewLayers(
    queries.value.flatMap((query) => (query.data ? [query.data] : [])),
    lang.value,
  ),
)

// Every distribution is on until the person turns one off.
const chosen = ref<string[]>()
const on = computed({
  get: () => chosen.value ?? layers.value.map((layer) => layer.id),
  set: (value: string[]) => {
    chosen.value = value
  },
})

const href = (id: string) => `/distributions/${encodeURIComponent(id)}`

const sources = computed<MapSource[]>(() =>
  layers.value.flatMap((layer, index) =>
    on.value.includes(layer.id)
      ? [
          {
            id: layer.id,
            title: layer.title,
            color: layerColor(index),
            preview: layer.preview,
            href: href(layer.id),
          },
        ]
      : [],
  ),
)
const rail = computed(() =>
  layers.value.map((layer, index) => ({
    id: layer.id,
    label: layer.title,
    description: labels.nature(layer.nature),
    color: layerColor(index),
  })),
)

// The dataset's own map is the fallback when no distribution's tiles can be read.
const whole = computed<MapSource[]>(() =>
  props.dataset.preview
    ? [
        {
          id: props.dataset.id,
          title: props.title,
          color: layerColor(0),
          preview: props.dataset.preview,
          href: `/datasets/${encodeURIComponent(props.dataset.id)}`,
        },
      ]
    : [],
)
const bbox = computed(() =>
  validBbox(props.dataset.bbox) ? props.dataset.bbox : undefined,
)
</script>

<template>
  <section>
    <h2 class="sr-only">{{ t('discovery.map.title') }}</h2>
    <p
      v-if="loading"
      class="text-ink-muted motion-safe:animate-pulse"
      role="status"
    >
      {{ t('discovery.map.loading') }}
    </p>
    <template v-else>
      <InlineNotice v-if="failed" class="mb-4">
        {{ t('discovery.map.someFailed') }}
      </InlineNotice>
      <MapLayerRail
        v-if="layers.length"
        v-model:selected="on"
        :layers="rail"
        :title="t('discovery.map.railTitle')"
        :all-label="t('discovery.map.showAll')"
        :clear-label="t('discovery.map.hideAll')"
      >
        <PreviewMap
          :sources="sources"
          :bbox="bbox"
          :label="t('discovery.map.datasetLabel')"
          show-source
        />
      </MapLayerRail>
      <PreviewMap
        v-else
        :sources="whole"
        :bbox="bbox"
        :label="t('discovery.map.datasetLabel')"
      />
    </template>
  </section>
</template>
