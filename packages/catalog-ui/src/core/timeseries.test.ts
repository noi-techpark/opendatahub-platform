import { describe, expect, it } from 'vitest'
import { groupTimeseries } from './timeseries.ts'

const observation = (
  name: string,
  period: number,
  extra: Record<string, string> = {},
) => ({ name, unit: '', type: 'Instantaneous', period, ...extra })

describe('groupTimeseries', () => {
  it('makes one row of a name measured at two periods, shortest period first', () => {
    const rows = groupTimeseries([
      observation('a', 300),
      observation('b', 60),
      observation('a', 60),
    ])
    expect(rows.map((row) => row.name)).toEqual(['a', 'b'])
    expect(rows[0]?.every).toBe('1 min, 5 min')
  })

  it('takes the first unit, description and address that are not empty', () => {
    const [row] = groupTimeseries([
      observation('a', 60),
      observation('a', 300, {
        unit: 'count',
        description: 'Free',
        url: 'https://api.example/a',
      }),
      observation('a', 600, { unit: 'other', url: 'https://api.example/b' }),
    ])
    expect(row).toMatchObject({
      unit: 'count',
      description: 'Free',
      url: 'https://api.example/a',
    })
  })

  it('leaves the address empty when no observation has one', () => {
    expect(groupTimeseries([observation('a', 60)])[0]?.url).toBe('')
  })
})
