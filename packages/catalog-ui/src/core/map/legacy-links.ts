import {
  parseSelectionKey,
  selectionKey,
} from 'opendatahub-vue-design/url-state'
import { entryDeclarations, entryId } from './entries.ts'

/** The entries the map has for `id`, in the order of `entryDeclarations`; none when `id` was never split. */
function entriesOf(id: string, known: readonly string[]) {
  return entryDeclarations
    .map((declaration) => entryId(id, declaration.key))
    .filter((entry) => known.includes(entry))
}

/**
 * Layer ids of an address written before a distribution was split into routes and stops: an id the
 * map does not know that names a split distribution stands for all its entries. Any other id is
 * left as it is, known or not.
 */
export function currentLayerIds(
  ids: readonly string[],
  known: readonly string[],
): string[] {
  const current = ids.flatMap((id) => {
    if (known.includes(id)) return [id]
    const entries = entriesOf(id, known)
    return entries.length > 0 ? entries : [id]
  })
  return [...new Set(current)]
}

/**
 * The keys to try, in order, for a selection `<layer>:<record>` of an address written before its
 * layer was split: one for each entry of the layer. The record is in the tiles of exactly one of
 * them, the one whose source layer holds it, so the first the map finds is the right one. A key whose
 * layer the map knows, or never split, is the only candidate.
 */
export function currentSelectionKeys(
  key: string,
  known: readonly string[],
): string[] {
  const selection = parseSelectionKey(key)
  if (!selection || known.includes(selection.layer)) return [key]
  const entries = entriesOf(selection.layer, known)
  return entries.length > 0
    ? entries.map((layer) => selectionKey({ layer, id: selection.id }))
    : [key]
}
