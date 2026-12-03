import { breakpoints } from '../dashboard/types.ts'

/** Width of the add panel when it stands beside the dashboard, and the gap between them. */
export const railWidth = 360
export const railGap = 24

/** The grid reaches 16 px past its column on each side (`-m-4`), and its breakpoint is read from that width. */
const gridBleed = 32

/**
 * Where the add panel goes:
 * - `beside`: a column next to the dashboard, which narrows for it;
 * - `over`: a side sheet over the dashboard's right edge, which does not move or narrow anything;
 * - `sheet`: a bottom sheet, for a phone.
 */
export type RailSide = 'beside' | 'over' | 'sheet'

/**
 * Where the panel goes, from the width of the row that holds the dashboard and from whether the
 * screen is a phone's: beside the dashboard when the grid still keeps the wide layout's minimum next
 * to it, so the layout being edited is the one that is seen; over its right edge on any other
 * screen that is not a phone; a bottom sheet on a phone.
 */
export function railSide(rowWidth: number, phone: boolean): RailSide {
  if (phone) return 'sheet'
  const room = rowWidth + gridBleed - railWidth - railGap
  return room >= breakpoints.lg.min ? 'beside' : 'over'
}

/** The edge of the screen a side sheet over the dashboard stands at. */
export type RailEdge = 'left' | 'right'

/**
 * The edge a side sheet leaves a widget clear of: the right one, unless the widget reaches under
 * it and is clear of the left one. A widget is a span of screen columns (`left`, `right`).
 */
export function railEdge(
  widget: { left: number; right: number },
  screenWidth: number,
): RailEdge {
  const underRight = widget.right > screenWidth - railWidth
  const underLeft = widget.left < railWidth
  return underRight && !underLeft ? 'left' : 'right'
}
