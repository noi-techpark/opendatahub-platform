import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { withSetup } from '../test/support.ts'
import { useStateReport } from './use-state-report.ts'

const moved = {
  center: [11, 46],
  zoom: 9,
  bounds: [10, 45, 12, 47],
  selected: undefined,
  layers: ['parking', 'parking.inventory'],
} as never

async function start() {
  const events: Array<[string, unknown]> = []
  const inputs = {
    active: ref(['parking']),
    selected: ref<string>(),
    query: ref(''),
  }
  const { value: report } = await withSetup(() =>
    useStateReport({
      ...inputs,
      emit: (name, detail) => events.push([name, detail]) > 0,
    }),
  )
  return { report, events, ...inputs }
}

describe('useStateReport', () => {
  it('says nothing before the map has reported', async () => {
    const { query, events } = await start()
    query.value = 'bus'
    await flushPromises()
    expect(events).toEqual([])
  })

  it('adds what only the element knows to the state of the map', async () => {
    const { report, selected, query, events } = await start()
    selected.value = 'parking:7'
    query.value = 'bus'
    report.onState(moved)
    expect(events).toEqual([
      [
        'odh-map-state',
        {
          center: [11, 46],
          zoom: 9,
          bounds: [10, 45, 12, 47],
          selected: 'parking:7',
          layers: ['parking', 'parking.inventory'],
          active: ['parking'],
          query: 'bus',
        },
      ],
    ])
  })

  it('reports again when the search changes without the map moving', async () => {
    const { report, query, events } = await start()
    report.onState(moved)
    query.value = 'bus'
    await flushPromises()
    expect(events).toHaveLength(2)
    expect(events[1]![1]).toMatchObject({ query: 'bus', zoom: 9 })
  })
})
