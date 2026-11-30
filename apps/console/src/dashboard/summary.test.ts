import { describe, expect, it } from 'vitest'
import { parsePin } from './pin.ts'
import { pinFacts } from './summary.ts'
import type { SummaryContext } from './summary.ts'
import { encodePayload } from '@opendatahub/pin'

const ctx: SummaryContext = {
  fact: (name, values) => (values ? `${name}:${JSON.stringify(values)}` : name),
  dateTime: (value) => `at ${value}`,
  stationNames: new Map([
    ['ParkingStation/105', 'P05 - Laurin'],
    ['MeteoStation/S1', 'Bolzano'],
  ]),
  datasetTitles: new Map([['museums', 'Museums']]),
  optionValue: (name, value) => `${name}=${value}`,
}
const origins = {
  databrowser: 'https://databrowser.opendatahub.com',
  analytics: 'https://a.example',
  catalog: 'https://d.example',
}

function facts(tool: string, kind: string, payload: unknown) {
  const result = parsePin(
    new URLSearchParams({
      v: '1',
      tool,
      kind,
      payload: encodePayload(payload),
    }),
    origins,
  )
  if (!result.ok) throw new Error(result.failure.reason)
  return pinFacts(result.pin, ctx)
}

describe('pinFacts', () => {
  it('says what a Databrowser pin opens, with the address it builds', () => {
    const list = facts('databrowser', 'custom-view', {
      label: 'Big hotels',
      dataset: 'tourism/Accommodation',
      filters: [{ field: 'Beds', operator: 'ge', value: '100' }],
      columns: ['Id'],
    })
    expect(list.map((fact) => fact.label)).toEqual([
      'opens',
      'filter',
      'columns',
      'sortedBy',
      'address',
    ])
    expect(list[0]!.value).toBe('tourism/Accommodation')
    expect(list[1]!.value).toBe('ge(Beds,100)')
    expect(list[4]).toMatchObject({
      mono: true,
      value:
        'https://databrowser.opendatahub.com/dataset/table/tourism/Accommodation?rawfilter=ge(Beds,100)&fields=Id',
    })
  })

  it('reads the table out of a catalogue distribution address', () => {
    const list = facts('databrowser', 'table-view', {
      label: 'Sensors',
      url: 'https://databrowser.opendatahub.com/catalog/distributions/parking-stations.bolzano.inventory',
    })
    expect(list[0]).toMatchObject({
      label: 'opens',
      value: 'parking-stations.bolzano.inventory',
    })
    expect(list.at(-1)).toMatchObject({ label: 'address', mono: true })
  })

  it('names the stations it knows and falls back to their code', () => {
    const list = facts('analytics', 'chart', {
      stationType: 'ParkingStation',
      stations: ['105', '999'],
      dataType: 'free',
    })
    expect(list[0]!.value).toBe('P05 - Laurin, 999')
    expect(list.map((fact) => fact.label)).toContain('groupedBy')
    expect(list.map((fact) => fact.value)).toContain('period=3d')
    expect(list.map((fact) => fact.value)).toContain('dataType=free')
  })

  it('names the stations of a chart from another tool, whatever their type, and its window', () => {
    const list = facts('databrowser', 'chart', {
      range: { from: '2026-11-24T10:00:00Z', to: '2026-11-25T10:00:00Z' },
      series: [
        {
          distribution: 'parking-stations.bolzano.inventory',
          stationType: 'ParkingStation',
          station: '105',
          dataType: 'free',
        },
        {
          distribution: 'weather-stations.meteo',
          stationType: 'MeteoStation',
          station: 'S1',
          dataType: 'air-temperature',
        },
        {
          distribution: 'weather-stations.meteo',
          stationType: 'MeteoStation',
          station: 'S2',
          dataType: 'air-temperature',
        },
      ],
    })
    expect(list.map((fact) => [fact.label, fact.value])).toEqual([
      ['stations', 'P05 - Laurin, Bolzano, S2'],
      ['measurement', 'dataType=free, dataType=air-temperature'],
      ['period', 'at 2026-11-24T10:00:00Z – at 2026-11-25T10:00:00Z'],
      ['groupedBy', 'aggregation=hour, statistic=mean'],
    ])
  })

  it('names the datasets of a map and its centre', () => {
    const list = facts('catalog', 'map', {
      layers: ['museums', 'other'],
      zoom: 9,
    })
    expect(list[0]!.value).toBe('Museums, other')
    expect(list[1]!.value).toContain('zoom')
  })

  it('says none instead of an empty value', () => {
    const list = facts('databrowser', 'custom-view', {
      label: 'x',
      dataset: 'tourism/Accommodation',
    })
    expect(list[1]!.value).toBe('none')
    expect(list[2]!.value).toBe('none')
  })
})
