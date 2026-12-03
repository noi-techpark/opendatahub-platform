import type { PlacedWidget } from './types.ts'

/** Another widget of the same kind with the same options, whatever its title: what a second pin of one view would be. */
export function hasCopy(widgets: PlacedWidget[], id: string): boolean {
  const widget = widgets.find((entry) => entry.id === id)
  if (!widget) return false
  const key = (options: PlacedWidget['options']) =>
    JSON.stringify({ ...options, title: '' })
  return widgets.some(
    (other) =>
      other.id !== id &&
      other.type === widget.type &&
      key(other.options) === key(widget.options),
  )
}
