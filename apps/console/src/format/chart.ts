export interface Point {
  x: number
  y: number
}

/**
 * The points of a trend line inside a `width` by `height` box, with `inset` kept free all round so
 * the stroke and the last dot are not cut. A flat series runs through the middle.
 */
export function trendPoints(
  values: readonly number[],
  width: number,
  height: number,
  inset: number,
): Point[] {
  const low = Math.min(...values)
  const span = Math.max(...values) - low
  const last = Math.max(1, values.length - 1)
  return values.map((value, index) => ({
    x: inset + (index / last) * (width - 2 * inset),
    y:
      span === 0
        ? height / 2
        : height - inset - ((value - low) / span) * (height - 2 * inset),
  }))
}

export const pathOf = (points: readonly Point[]): string =>
  points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`,
    )
    .join('')

const steps = [1, 2, 2.5, 5, 10]

/** A value axis from zero up to the first multiple of a round step that holds `max`, in at most `intervals` steps. */
export function valueAxis(
  max: number,
  intervals = 3,
): { max: number; ticks: number[] } {
  const rough = max / intervals
  const scale = 10 ** Math.floor(Math.log10(rough > 0 ? rough : 1))
  const step =
    steps.map((s) => s * scale).find((s) => Math.ceil(max / s) <= intervals) ??
    10 * scale
  const count = Math.max(1, Math.ceil(max / step))
  return {
    max: count * step,
    ticks: Array.from({ length: count + 1 }, (_, index) => index * step),
  }
}

/** The index of the value nearest to `x` among `count` values spread over `width`. */
export function indexAt(x: number, width: number, count: number): number {
  if (count < 2 || width <= 0) return 0
  return Math.max(0, Math.min(count - 1, Math.round((x / width) * (count - 1))))
}
