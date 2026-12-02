import { describe, expect, it } from 'vitest'
import { MAX_PAYLOAD_CHARS, PIN_VERSION, pinLink } from './index.ts'
import type { PinPayloads } from './index.ts'

const consoleUrl = 'https://console.example.org'

const chart: PinPayloads['databrowser']['chart'] = {
  title: 'free, Freie Plätze: più',
  range: { preset: '3d' },
  series: [
    {
      distribution: 'bike-parking.sta.timeseries',
      stationType: 'BikeParking',
      station: '1930',
      dataType: 'free',
      period: 600,
    },
    {
      distribution: 'parking-stations.bolzano.inventory',
      stationType: 'ParkingStation',
      station: '105',
      dataType: 'occupied',
    },
  ],
}

const windowChart: PinPayloads['databrowser']['chart'] = {
  range: { from: '2026-11-24T10:00:00.000Z', to: '2026-11-26T10:00:00.000Z' },
  series: [chart.series[0]!],
}

const tableView: PinPayloads['databrowser']['table-view'] = {
  label: 'Hotels in Brixen / Bressanone – Südtirol',
  url: 'https://databrowser.example.org/dataset/table/tourism/Accommodation?rawfilter=eq(Active,true)&language=de',
}

/**
 * The links of this package for a few payloads, written to `contract/pin-links.json`. Tools that
 * cannot import this package (the Databrowser) keep a copy of the file and test their own encoder
 * against it, so a change of the contract shows here first and drift fails there.
 */
describe('the pin contract fixture', () => {
  it('matches the links this package builds', async () => {
    const entries = [
      ['chart', chart],
      ['chart', windowChart],
      ['table-view', tableView],
    ] as const
    const fixture = {
      version: PIN_VERSION,
      maxPayloadChars: MAX_PAYLOAD_CHARS,
      consoleUrl,
      links: entries.map(([kind, payload]) => ({
        tool: 'databrowser',
        kind,
        payload,
        link: pinLink(consoleUrl, 'databrowser', kind, payload as never),
      })),
    }
    await expect(`${JSON.stringify(fixture, null, 2)}\n`).toMatchFileSnapshot(
      '../contract/pin-links.json',
    )
  })
})
