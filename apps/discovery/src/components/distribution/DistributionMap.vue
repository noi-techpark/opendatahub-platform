<script setup lang="ts">
import {
  localized,
  validBbox,
  type Distribution,
} from '@opendatahub/catalog-ui'
import { useMessages } from '@opendatahub/i18n/vue'
import { computed } from 'vue'
import { useContentLanguage } from '../../composables/use-content-language.ts'
import { layerColor } from '../map/layer-colors.ts'
import PreviewMap, { type MapSource } from '../map/PreviewMap.vue'

const props = defineProps<{ distribution: Distribution }>()

const { t } = useMessages()
const { lang } = useContentLanguage()

const sources = computed<MapSource[]>(() => {
  const preview = props.distribution.enhancement.preview
  if (!preview) return []
  return [
    {
      id: props.distribution.id,
      title: localized(props.distribution.detail, lang.value).title,
      color: layerColor(0),
      preview,
      href: `/distributions/${encodeURIComponent(props.distribution.id)}`,
    },
  ]
})
const bbox = computed(() =>
  validBbox(props.distribution.enhancement.bbox)
    ? props.distribution.enhancement.bbox
    : undefined,
)
</script>

<template>
  <section>
    <h2 class="sr-only">{{ t('discovery.map.title') }}</h2>
    <PreviewMap
      :sources="sources"
      :bbox="bbox"
      :label="t('discovery.map.distributionLabel')"
    />
  </section>
</template>
