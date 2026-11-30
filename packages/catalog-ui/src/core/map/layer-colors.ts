const colorTokens = [
  'map-kind-1',
  'map-kind-2',
  'map-kind-3',
  'map-kind-4',
  'map-kind-5',
  'map-kind-6',
  'map-kind-7',
  'map-kind-8',
]

/** The colour token of the n-th layer of a map; the ninth follows the first again. */
export const layerColor = (index: number) =>
  colorTokens[index % colorTokens.length]!

/** A letter for the layers after the last colour, the second cue that tells them from the first ones. */
export function layerInitial(index: number) {
  if (index < colorTokens.length) return undefined
  const round = Math.floor(index / colorTokens.length) - 1
  return String.fromCharCode(65 + (round % 26))
}
