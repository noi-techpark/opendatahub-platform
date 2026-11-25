import { describe, expect, it, vi } from 'vitest'
import { STATION_PAGE, createStationFinder } from './stations.ts'

const answer = (stations: [string, string][]) =>
  Response.json({
    data: stations.map(([scode, sname]) => ({ scode, sname })),
  })

describe('createStationFinder', () => {
  it('lists a type once and answers searches from the list', async () => {
    const get = vi.fn<(url: string) => Promise<Response>>(async () =>
      answer([
        ['105', 'P05 - Laurin'],
        ['106', 'P06 - Lauben'],
        ['107', 'Bressanone'],
      ]),
    )
    const finder = createStationFinder('https://api.example', get)
    expect(
      (await finder.search('ParkingStation', 'lau')).map((s) => s.scode),
    ).toEqual(['105', '106'])
    expect(await finder.search('ParkingStation', 'bress')).toHaveLength(1)
    expect(await finder.search('ParkingStation', '')).toHaveLength(3)
    expect(get).toHaveBeenCalledTimes(1)
    expect(get.mock.calls[0]![0]).toContain('/v2/flat/ParkingStation?')
  })

  it('asks the API for a type with more stations than a page', async () => {
    const many = Array.from(
      { length: STATION_PAGE },
      (_, i): [string, string] => [`${i}`, `Sensor ${i}`],
    )
    const get = vi
      .fn()
      .mockResolvedValueOnce(answer(many))
      .mockResolvedValueOnce(answer([['9', 'Sensor 9']]))
    const finder = createStationFinder('https://api.example', get)
    const found = await finder.search('TrafficSensor', 'sensor 9')
    expect(found).toEqual([{ scode: '9', sname: 'Sensor 9' }])
    expect(get.mock.calls[1]![0]).toContain('sname.ire.sensor%209')
  })

  it('names the stations it knows by code', async () => {
    const finder = createStationFinder('https://api.example', async () =>
      answer([['105', 'P05 - Laurin']]),
    )
    expect((await finder.names('ParkingStation')).get('105')).toBe(
      'P05 - Laurin',
    )
  })

  it('reports an API error and asks again next time', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(new Response('limit', { status: 429 }))
      .mockResolvedValueOnce(answer([['1', 'One']]))
    const finder = createStationFinder('https://api.example', get)
    await expect(finder.search('ParkingStation', '')).rejects.toThrow('429')
    await expect(finder.search('ParkingStation', '')).resolves.toHaveLength(1)
  })
})
