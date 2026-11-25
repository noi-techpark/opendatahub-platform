import type {
  MapErrorEvent,
  MapInView,
  MapLayerSpec,
  MapStateEvent,
  MapView,
} from '@odh/design-system/map'
import { allLayers } from '@odh/design-system/map'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { fill } from './text.ts'
import type { MapText } from './text.ts'
import type { MapOptions } from './options.ts'

export type MapHandle = InstanceType<typeof MapView>

interface Inputs {
  map: Ref<MapHandle | undefined>
  options: Ref<MapOptions>
  layers: Ref<MapLayerSpec[]>
  /** Anything that moves the places in view without the view moving, such as new positions. */
  changes: Ref<unknown>
  text: Ref<MapText>
  emit: (name: string, detail?: unknown, cancelable?: boolean) => boolean
  widgetEvent: (name: string, detail?: unknown) => boolean
}

const signature = (place: MapInView) =>
  `${place.key ?? ''}|${place.layerId ?? ''}|${place.type}|${place.title}|${place.count}`

/** The view of the map and what the person does with it: panning, the places in view and their search. */
export function useMapState({
  map,
  options,
  layers,
  changes,
  text,
  emit,
  widgetEvent,
}: Inputs) {
  const view = computed(() => ({
    center: [options.value.lng, options.value.lat] as [number, number],
    zoom: options.value.zoom,
  }))

  let current: MapStateEvent | undefined
  // One source per number: an edit of another option does not bring a panned map back.
  watch(
    [
      () => options.value.lng,
      () => options.value.lat,
      () => options.value.zoom,
    ],
    ([lng, lat, zoom]) => {
      const centre = current?.center
      const same =
        centre &&
        Math.abs(centre[0] - lng) < 1e-4 &&
        Math.abs(centre[1] - lat) < 1e-4 &&
        Math.abs((current?.zoom ?? 0) - zoom) < 0.05
      if (!same) map.value?.flyTo({ center: [lng, lat], zoom })
    },
  )

  const placeQuery = ref('')
  const inView = shallowRef<MapInView[]>([])
  function refreshInView() {
    const next = map.value?.featuresInView() ?? []
    const same =
      next.length === inView.value.length &&
      next.every((place, i) => signature(place) === signature(inView.value[i]!))
    if (!same) inView.value = next
  }
  watch([placeQuery, changes], refreshInView, { flush: 'post' })

  function onState(event: MapStateEvent) {
    const moved =
      !current ||
      event.center[0] !== current.center[0] ||
      event.center[1] !== current.center[1] ||
      event.zoom !== current.zoom
    current = event
    emit('odh-map-state', event)
    if (moved) {
      widgetEvent('change', {
        lng: +event.center[0].toFixed(4),
        lat: +event.center[1].toFixed(4),
        zoom: +event.zoom.toFixed(1),
      })
    }
    refreshInView()
  }

  const failure = ref('')
  function onError(event: MapErrorEvent) {
    widgetEvent('error', { message: event.message, layerId: event.layerId })
    if (event.code === 'layer-failed') {
      failure.value = fill(text.value.notes.layerFailed, {
        layer: event.layerId ?? '',
      })
    }
  }

  const layerTitles = computed(() =>
    Object.fromEntries(
      allLayers(layers.value).map((layer) => [layer.id, layer.title]),
    ),
  )

  function choosePlace(place: MapInView) {
    if (place.layerId && place.id) map.value?.select(place.layerId, place.id)
    map.value?.flyTo({ center: place.position, zoom: 15 })
  }

  function chooseMember(layerId: string | undefined, id: string) {
    if (layerId) map.value?.select(layerId, id)
  }

  return {
    view,
    placeQuery,
    inView,
    layerTitles,
    failure,
    onState,
    onError,
    choosePlace,
    chooseMember,
  }
}
