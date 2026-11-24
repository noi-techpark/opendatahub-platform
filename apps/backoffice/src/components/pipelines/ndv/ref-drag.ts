import { REF_DRAG_TYPE } from './schema.ts'

export function startRefDrag(event: DragEvent, path: string) {
  if (!event.dataTransfer) return
  event.dataTransfer.setData(REF_DRAG_TYPE, path)
  event.dataTransfer.setData('text/plain', `\${${path}}`)
  event.dataTransfer.effectAllowed = 'copy'
}

export function draggedRef(event: DragEvent): string {
  return event.dataTransfer?.getData(REF_DRAG_TYPE) ?? ''
}

export function carriesRef(event: DragEvent): boolean {
  return Boolean(event.dataTransfer?.types.includes(REF_DRAG_TYPE))
}
