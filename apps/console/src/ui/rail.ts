import { breakpoints } from '../dashboard/types.ts'

/** Width of the add panel when it stands beside the dashboard, and the gap between them. */
export const railWidth = 360
export const railGap = 24

/** The grid reaches 16 px past its column on each side (`-m-4`), and its breakpoint is read from that width. */
const gridBleed = 32

export type RailSide = 'beside' | 'sheet'

/**
 * Where the add panel goes, from the width of the row that holds the dashboard: beside it when the
 * grid still keeps the wide layout's minimum next to it, so the layout being edited is the one
 * that is seen; as a sheet over the lower part otherwise.
 */
export function railSide(rowWidth: number): RailSide {
  const room = rowWidth + gridBleed - railWidth - railGap
  return room >= breakpoints.lg.min ? 'beside' : 'sheet'
}
