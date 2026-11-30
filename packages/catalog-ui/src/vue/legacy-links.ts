import { watch } from 'vue'
import {
  currentLayerIds,
  currentSelectionKeys,
} from '../core/map/legacy-links.ts'

export interface LegacyLayersInputs {
  /** Ids of every layer the map has; nothing is read before there are some. */
  known: () => readonly string[]
  /** The layers the address names, as it was written. */
  named: () => readonly string[] | undefined
  /** Writes the layers the address names, without a new history entry. */
  write: (ids: string[]) => void
}

/**
 * Rewrites an address that names a distribution since split into routes and stops (`layers=<id>`)
 * to name the parts, so a link from before the split still shows what it showed.
 */
export function useLegacyLayers({ known, named, write }: LegacyLayersInputs) {
  watch(
    [known, named],
    ([layers, ids]) => {
      if (!ids || layers.length === 0) return
      const current = currentLayerIds(ids, layers)
      if (
        current.length !== ids.length ||
        current.some((id, i) => id !== ids[i])
      )
        write(current)
    },
    { immediate: true },
  )
}

export interface LegacySelectionInputs {
  /** Ids of every layer the map has; nothing is read before there are some. */
  known: () => readonly string[]
  /** The selection as the address holds it, `<layer>:<record>`. */
  selected: () => string | undefined
  /** Replaces the selection without a new history entry; undefined drops it. */
  select: (key: string | undefined) => void
}

/** The part of the map's `error` event the selection reads. */
export interface SelectionError {
  code: string
  message: string
}

/**
 * Resolves a selection `<layer>:<record>` from before the layer was split into routes and stops
 * to the part whose tiles hold the record: the parts are tried in turn, each until the map reports
 * it did not find the record there, and the selection is dropped when none holds it.
 */
export function useLegacySelection({
  known,
  selected,
  select,
}: LegacySelectionInputs) {
  let trying: string | undefined
  let rest: string[] = []

  watch(
    [known, selected],
    ([layers, key]) => {
      if (!key || key === trying || layers.length === 0) return
      const [first, ...others] = currentSelectionKeys(key, layers)
      if (first === undefined || first === key) return
      trying = first
      rest = others
      select(first)
    },
    { immediate: true },
  )

  function onError(event: SelectionError) {
    if (event.code !== 'selection-not-found' || event.message !== trying) return
    const next = rest.shift()
    trying = next
    // The map clears the selection right after reporting the error; the next part is set once it has.
    if (next !== undefined) queueMicrotask(() => select(next))
  }

  return { onError }
}
