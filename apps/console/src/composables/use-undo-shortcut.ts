import { onBeforeUnmount, onMounted } from 'vue'
import type { Dashboard } from './use-dashboard.ts'

/** Ctrl+Z (Cmd+Z) undoes the last change of the draft, except while typing in a field or while `enabled` says no. */
export function useUndoShortcut(
  dash: Pick<Dashboard, 'editing' | 'undo'>,
  enabled: () => boolean = () => true,
) {
  function onKeydown(event: KeyboardEvent) {
    const field =
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    if (
      dash.editing &&
      enabled() &&
      !field &&
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'z'
    ) {
      event.preventDefault()
      dash.undo()
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
