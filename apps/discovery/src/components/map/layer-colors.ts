// The design system's colour tokens for map kinds, in the order it recommends using them.
const tokens = [
  'map-kind-1',
  'map-kind-2',
  'map-kind-3',
  'map-kind-4',
  'map-kind-5',
  'map-kind-6',
  'map-kind-7',
  'map-kind-8',
]

/** The colour token of the n-th layer of a map; the eighth is followed by the first again. */
export function layerColor(index: number) {
  return tokens[index % tokens.length]!
}

/**
 * A letter for the layers after the last colour, which repeat the first ones: the second cue that
 * tells the ninth layer from the first.
 */
export function layerInitial(index: number) {
  if (index < tokens.length) return undefined
  const round = Math.floor(index / tokens.length) - 1
  return String.fromCharCode(65 + (round % 26))
}
