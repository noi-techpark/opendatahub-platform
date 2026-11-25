import { watch, computed, ref } from 'vue'
import type { Ref } from 'vue'
import type { MapText } from './text.ts'
import type { MapHandle } from './use-map-state.ts'
import type { MapOptions } from './options.ts'

/**
 * A style with only a background, for when the base map's own cannot be had: the layers of the
 * catalog are still drawn. Labels need a glyph server, so the one beside the style is named; if it
 * is down too, the labels are missing and nothing else.
 */
export function emptyStyle(styleUrl: string) {
  let glyphs: string | undefined
  try {
    glyphs = `${new URL(styleUrl).origin}/fonts/{fontstack}/{range}.pbf`
  } catch {
    glyphs = undefined
  }
  return {
    version: 8 as const,
    ...(glyphs ? { glyphs } : {}),
    sources: {},
    layers: [
      {
        id: 'background',
        type: 'background' as const,
        paint: { 'background-color': '#eef0f3' },
      },
    ],
  }
}

interface Inputs {
  map: Ref<MapHandle | undefined>
  options: Ref<MapOptions>
  text: Ref<MapText>
  widgetEvent: (name: string, detail?: unknown) => boolean
}

/**
 * Falls back to an empty style when the base map never loads, tells the page, and tries the
 * configured style again when the option changes. The map takes a style object where it is typed to
 * take a URL, which MapLibre accepts.
 */
export function useBaseMap({ map, options, text, widgetEvent }: Inputs) {
  const failed = ref(false)
  const style = computed(() =>
    failed.value
      ? (emptyStyle(options.value.styleUrl) as unknown as string)
      : options.value.styleUrl,
  )
  watch(
    () => options.value.styleUrl,
    () => (failed.value = false),
  )
  watch(
    () => map.value?.map,
    (instance) => {
      if (!instance) return
      let loaded = false
      instance.on('style.load', () => {
        loaded = true
      })
      instance.on('error', (event) => {
        if (loaded || failed.value) return
        failed.value = true
        widgetEvent('error', {
          message: text.value.notes.noBaseMap,
          code: 'base-map',
          detail: event.error?.message,
        })
      })
    },
    { immediate: true },
  )
  return { style, failed }
}
