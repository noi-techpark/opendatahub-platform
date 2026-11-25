import { describe, expect, it } from 'vitest'
import { factRows } from './facts.ts'

const fact = (key: string, value: unknown, unit?: string) =>
  ({
    key,
    label: { en: key.toUpperCase(), de: `${key}-de` },
    value,
    unit,
  }) as Parameters<typeof factRows>[0][number]

describe('factRows', () => {
  it('keeps the order of the API and the label of the page language', () => {
    const rows = factRows(
      [fact('b', 1200, 'kB'), fact('a', 'TripUpdate')],
      'de',
    )
    expect(rows.map((row) => [row.label, row.value])).toEqual([
      ['b-de', '1.200 kB'],
      ['a-de', 'TripUpdate'],
    ])
  })

  it('falls back to English, then to the key', () => {
    const rows = factRows(
      [fact('x', 1), { key: 'y', label: {}, value: 2 } as never],
      'it',
    )
    expect(rows.map((row) => row.label)).toEqual(['X', 'y'])
  })

  it('drops values that say nothing', () => {
    const rows = factRows(
      [
        fact('zero', 0),
        fact('blank', '  '),
        fact('none', []),
        fact('range', {}),
        fact('kept', 3),
      ],
      'en',
    )
    expect(rows.map((row) => row.key)).toEqual(['kept'])
  })

  it('shows the first three values of a longer list and keeps all of them', () => {
    const [row] = factRows(
      [fact('frames', ['A', 'B', 'C', 'D', 'E', 'F'])],
      'en',
    )
    expect(row?.value).toBe('A, B, C')
    expect(row?.all).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
  })

  it('shows a short list whole', () => {
    const [row] = factRows([fact('frames', ['A', 'B', 'C'])], 'en')
    expect(row?.value).toBe('A, B, C')
    expect(row?.all).toBeUndefined()
  })

  it('writes a date range as two dates', () => {
    const [row] = factRows(
      [fact('period', { from: '2020-01-01', to: '2021-01-01' })],
      'en',
    )
    expect(row?.value).toBe('1 Jan 2020 – 1 Jan 2021')
  })
})
