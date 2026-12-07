import { allLayers, simplifyShape } from 'opendatahub-vue-design/map'
import type {
  MapClusterEvent,
  MapLayerFeature,
  MapLayerSpec,
  MapSelectEvent,
} from 'opendatahub-vue-design/map'
import {
  areaActions,
  entryBase,
  localized,
  recordActions,
} from '@opendatahub/catalog-ui'
import type {
  ActionContext,
  DetailAction,
  Dataset,
  Language,
  LayerMeta,
} from '@opendatahub/catalog-ui'
import { computed, shallowRef } from 'vue'
import type { Ref } from 'vue'
import type { AreaGroup } from './ClusterDetail.vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'
import type { MapOptions } from './options.ts'
import type { useMapData } from './use-map-data.ts'

interface Inputs {
  data: ReturnType<typeof useMapData>
  options: Ref<MapOptions>
  language: Ref<Language>
  text: Ref<MapText>
  layers: Ref<MapLayerSpec[]>
  emit: (name: string, detail?: unknown, cancelable?: boolean) => boolean
}

const datasetIdOf = (layer: MapLayerSpec | undefined, fallback: string) =>
  (layer?.meta as LayerMeta | undefined)?.datasetId ?? fallback

/** What a selected place or a cluster offers: its details, the tools that open it, and the areas of a cluster. */
export function useDetails({
  data,
  options,
  language,
  text,
  layers,
  emit,
}: Inputs) {
  const context = computed<ActionContext>(() => ({
    tools: data.tools.value,
    allow: options.value.tools.length ? options.value.tools : undefined,
    lang: language.value,
    catalogSite: options.value.catalogSite || undefined,
    labels: {
      api: text.value.detail.api,
      catalog: text.value.detail.catalog,
      collection: text.value.detail.collection,
      area: (count, tool) => fill(text.value.detail.area, { count, tool }),
    },
  }))

  function onSelect(event: MapSelectEvent) {
    const { feature, layer } = event
    emit('odh-map-select', {
      layerId: feature.layerId,
      id: feature.id,
      properties: feature.properties,
      meta: layer?.meta,
    })
    void data.dataset(datasetIdOf(layer, feature.layerId))
  }

  function actionsFor(
    record: MapLayerFeature,
    layer: MapLayerSpec | undefined,
  ) {
    const dataset = data.datasetFor(datasetIdOf(layer, record.layerId))
    if (!dataset) return []
    const href = record.properties.href
    return recordActions(
      dataset,
      record.id,
      context.value,
      typeof href === 'string' ? href : undefined,
    )
  }

  function collectionTitle(layer: MapLayerSpec | undefined) {
    const id = (layer?.meta as LayerMeta | undefined)?.collectionId
    const collection = id ? data.collectionOf(id) : undefined
    return collection
      ? localized(collection.detail, language.value).title
      : undefined
  }

  /** The dataset a layer's places belong to: the layer's own title unless it draws only a part of one, such as its stops. */
  function sourceTitle(layer: MapLayerSpec | undefined) {
    const id = (layer?.meta as LayerMeta | undefined)?.datasetId
    const dataset = id ? data.datasetFor(id) : undefined
    return dataset
      ? localized(dataset.detail, language.value).title
      : layer?.title
  }

  const areaGroups = shallowRef<AreaGroup[]>([])
  let run = 0
  async function onCluster(event: MapClusterEvent) {
    const mine = ++run
    const counts =
      event.layerCounts ??
      (event.layer ? { [event.layer.id]: event.count } : {})
    const entries = Object.entries(counts).filter(([, count]) => count > 0)
    const found = await Promise.all(
      entries.map(([id]) => data.dataset(entryBase(id))),
    )
    if (mine !== run) return
    const shape = simplifyShape(event.shape).wkt
    const known = allLayers(layers.value)
    areaGroups.value = entries.flatMap(([id, count], index) => {
      const dataset: Dataset | undefined = found[index]
      if (!dataset) return []
      return [
        {
          layerId: id,
          title: known.find((layer) => layer.id === id)?.title ?? id,
          count,
          actions: areaActions(
            dataset,
            count,
            { bbox: event.bbox, shape },
            context.value,
          ),
        },
      ]
    })
  }

  function navigate(action: DetailAction, click: MouseEvent) {
    const proceed = emit(
      'odh-widget-navigate',
      { kind: action.kind, toolId: action.toolId, url: action.href },
      true,
    )
    if (!proceed) click.preventDefault()
  }

  return {
    onSelect,
    onCluster,
    actionsFor,
    collectionTitle,
    sourceTitle,
    areaGroups,
    navigate,
  }
}
