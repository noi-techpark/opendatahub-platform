import type { InjectionKey, Ref } from 'vue'
import type { RailEdge } from '../../ui/rail.ts'

/** The elements the add panel is drawn as, for the page to ask where it is: set by whichever sheet is showing. */
export interface RailPanels {
  /** The panel itself; hidden while the draft is folded into the bar. */
  panel: Ref<HTMLElement | null>
  /** The bar a folded draft leaves on screen. */
  bar: Ref<HTMLElement | null>
  /** The edge a side sheet over the dashboard stands at. */
  edge: Ref<RailEdge>
}

export const railPanelsKey: InjectionKey<RailPanels> = Symbol('railPanels')
