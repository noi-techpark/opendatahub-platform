import type { MapLayerMarker, MapLayerSpec } from 'opendatahub-vue-design/map'
import { layerColor, layerInitial } from './layer-colors.ts'

/** The legend entries a preview's source layers are drawn as. */
export type EntryKey = 'routes' | 'stops'

/** What the page calls each entry, in the interface's language. */
export type EntryTitles = Record<EntryKey, string>

interface EntryDeclaration {
  key: EntryKey
  /** The source layers of a preview that this entry draws. */
  sourceLayers: readonly string[]
  /** What the entry's pins hold in place of the layer's letter. */
  marker?: MapLayerMarker
  /** Steps along the colour palette from the colour the preview's layer would have, so an entry never shares it with another of the same preview. */
  colorShift: number
}

/**
 * Which source layers of a preview are one switch of their own. A preview that names none of them
 * is one layer; one that names some is split into an entry for each, and what is left stays the
 * layer it was. Transit previews have lines and stops that a person turns on and off apart, and
 * the stops' symbol tells their clusters from the pins of any other layer.
 */
export const entryDeclarations: readonly EntryDeclaration[] = [
  {
    key: 'routes',
    sourceLayers: ['shapes', 'service_links'],
    colorShift: 0,
  },
  {
    key: 'stops',
    sourceLayers: ['stops', 'stop_places'],
    marker: { symbol: 'stop' },
    colorShift: 4,
  },
]

/** Entry ids follow their layer's id after this: it is no part of a dataset or distribution id and needs no escaping in an address. */
export const entrySeparator = '/'

export const entryId = (layerId: string, key: EntryKey) =>
  `${layerId}${entrySeparator}${key}`

/** The id of the layer an entry was made from; an id that is no entry's is its own. */
export const entryBase = (id: string) => id.split(entrySeparator, 1)[0]!

/** The colour token an entry takes when its layer would take the n-th. */
export function entryColor(index: number, key: EntryKey) {
  const { colorShift } = entryDeclarations.find((d) => d.key === key)!
  return layerColor(index + colorShift)
}

/** A distribution a merged preview draws, as one entry draws it: the same key to match the tiles' features, and the look of the entry. */
function keyOf(child: MapLayerSpec, declaration: EntryDeclaration) {
  return {
    ...child,
    kind: entryId(child.id, declaration.key),
    ...(declaration.marker ? { marker: declaration.marker } : {}),
  }
}

function entriesOf(layer: MapLayerSpec, titles: EntryTitles) {
  const { source } = layer
  if (source?.type !== 'tiles') return []
  return entryDeclarations.flatMap((declaration) => {
    const drawn = source.layers.filter((name) =>
      declaration.sourceLayers.includes(name),
    )
    if (drawn.length === 0) return []
    const entry: MapLayerSpec = {
      id: entryId(layer.id, declaration.key),
      title: titles[declaration.key],
      ...(declaration.marker ? { marker: declaration.marker } : {}),
      meta: layer.meta,
      ...(layer.children
        ? { children: layer.children.map((child) => keyOf(child, declaration)) }
        : {}),
      source: { ...source, layers: drawn },
    }
    return [{ key: declaration.key, layer: entry }]
  })
}

/** What no entry names, as the layer it was: undefined when nothing is left. */
function restOf(layer: MapLayerSpec): MapLayerSpec | undefined {
  const { source } = layer
  if (source?.type !== 'tiles') return layer
  const claimed = new Set(entryDeclarations.flatMap((d) => d.sourceLayers))
  const left = source.layers.filter((name) => !claimed.has(name))
  return left.length > 0
    ? { ...layer, source: { ...source, layers: left } }
    : undefined
}

/**
 * The layers a tiles layer is drawn as: one entry for each group of source layers that
 * `entryDeclarations` names, then the layer itself with what they leave, if anything. A layer that
 * is no tiles layer, or names none of them, is returned as it is. Entries carry the layer's `meta`
 * and its children, the distributions of a merged preview, each with the entry's look: the same
 * ids, which the tiles' keys name and a switch turns on and off, and a kind of its own.
 */
export function splitEntries(
  layer: MapLayerSpec,
  titles: EntryTitles,
): MapLayerSpec[] {
  const entries = entriesOf(layer, titles)
  const rest = entries.length > 0 ? restOf(layer) : layer
  return [...entries.map((entry) => entry.layer), ...(rest ? [rest] : [])]
}

/**
 * Colours the parts of a layer that `splitEntries` made from the place `index` the layer has in its
 * map's colours: the entries apart from one another, what is left as the layer.
 */
export function paintEntries(
  parts: MapLayerSpec[],
  layer: MapLayerSpec,
  index: number,
): MapLayerSpec[] {
  return parts.map((part) => {
    const key = part.id.slice(layer.id.length + entrySeparator.length)
    const entry = entryDeclarations.find(
      (declaration) => declaration.key === key,
    )
    return {
      ...part,
      color: entry ? entryColor(index, entry.key) : layerColor(index),
      initial: layerInitial(index),
    }
  })
}
