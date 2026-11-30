import {
  computed,
  ref,
  toValue,
  useId,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import { summarizeLive } from '../core/map/live-summary.ts'
import type { LiveSummary, LiveSummaryLine } from '../core/map/live-summary.ts'

export interface LiveStatusChip {
  summary: ComputedRef<LiveSummary>
  /** Whether the list of feeds is open under the chip. */
  open: Ref<boolean>
  /** The id the chip's button names in `aria-controls`. */
  panelId: string
  toggle: () => void
  close: () => void
}

/** What every map that shows its live feeds as one chip shares: the summary and the open state of the list. */
export function useLiveStatus(
  lines: MaybeRefOrGetter<readonly LiveSummaryLine[]>,
): LiveStatusChip {
  const open = ref(false)
  return {
    summary: computed(() => summarizeLive(toValue(lines))),
    open,
    panelId: useId(),
    toggle: () => {
      open.value = !open.value
    },
    close: () => {
      open.value = false
    },
  }
}
