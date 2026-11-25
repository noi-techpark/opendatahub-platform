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
