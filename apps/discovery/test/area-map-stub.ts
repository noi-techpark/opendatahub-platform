import { defineComponent, h } from 'vue'
import { valueOfWkt, wktOfValue } from '../src/components/search/area-value.ts'

/** Stands in for `area-map.ts`, whose map needs WebGL: it shows the value it holds and lets a test draw one. */
export const MapAreaFilter = defineComponent({
  props: {
    modelValue: { type: Object, default: undefined },
    labels: { type: Object, default: () => ({}) },
  },
  emits: ['update:modelValue'],
  render() {
    const value = this.modelValue as { wkt?: string } | undefined
    return h('div', [
      h('p', { 'data-test': 'held' }, value?.wkt ?? 'nothing'),
      h(
        'p',
        { 'data-test': 'announce' },
        (this.labels as Record<string, string>).announceSimplified,
      ),
      h(
        'button',
        {
          'data-test': 'draw',
          onClick: () =>
            this.$emit('update:modelValue', {
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [1, 2],
                    [3, 2],
                    [3, 4],
                    [1, 2],
                  ],
                ],
              },
              bbox: [1, 2, 3, 4],
              wkt: 'POLYGON ((1 2, 3 2, 3 4, 1 2))',
              simplified: { from: 401, to: 91 },
            }),
        },
        'draw',
      ),
    ])
  },
})

export { valueOfWkt, wktOfValue }
