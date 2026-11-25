import type { InjectionKey, Ref } from 'vue'

// What the nodes and edges need from the canvas.
export interface CanvasContext {
  editable: Ref<boolean>
  // The edge under the pointer, so its remove button shows.
  hoveredEdge: Ref<string>
  selectedEdge: Ref<string>
  // Opens the nodes panel for a step added after `nodeId`.
  askAdd(nodeId: string): void
  openMenu(nodeId: string, anchor: HTMLElement): void
  openDetails(nodeId: string): void
  askDelete(nodeId: string): void
  removeEdge(edgeId: string): void
  // Shows every socket of a card, or folds it back to the connected and required ones.
  toggleSockets(nodeId: string): void
  hoverEdge(edgeId: string): void
}

export const canvasKey: InjectionKey<CanvasContext> = Symbol('flow-canvas')
