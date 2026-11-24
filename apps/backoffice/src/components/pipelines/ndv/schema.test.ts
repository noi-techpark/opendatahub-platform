import { describe, expect, it } from 'vitest'
import { parseLines, rowsOf, tableOf, typeOfValue } from './schema.ts'

describe('typeOfValue', () => {
  it.each([
    [1, 'integer'],
    [1.5, 'number'],
    ['a', 'string'],
    [true, 'boolean'],
    [null, 'null'],
    [[1], 'list'],
    [{}, 'object'],
  ])('names %j as %s', (value, type) => {
    expect(typeOfValue(value)).toBe(type)
  })
})

describe('rowsOf', () => {
  it('lists the fields of an object with the reference path of each', () => {
    expect(
      rowsOf({ a: 1, b: { c: 'x' } }, 'steps.fetch.outputs.stats').map(
        (row) => [row.path, row.type, row.depth],
      ),
    ).toEqual([
      ['steps.fetch.outputs.stats.a', 'integer', 0],
      ['steps.fetch.outputs.stats.b', 'object', 0],
      ['steps.fetch.outputs.stats.b.c', 'string', 1],
    ])
  })

  it('lists the keys of the entries of a list of objects', () => {
    const rows = rowsOf([{ id: 1 }, { id: 2, name: 'x' }], 'r')
    expect(rows.map((row) => row.name)).toEqual(['id', 'name'])
  })

  it('lists nothing for a scalar', () => {
    expect(rowsOf('text', 'r')).toEqual([])
  })
})

describe('parseLines', () => {
  it('reads one value per line and stops at a line cut in the middle', () => {
    expect(parseLines('{"a":1}\n\n{"a":2}\n{"a":')).toEqual([
      { a: 1 },
      { a: 2 },
    ])
  })

  it('reads a record separator before a GeoJSONSeq feature', () => {
    expect(parseLines('\u001e{"type":"Feature"}')).toEqual([
      { type: 'Feature' },
    ])
  })
})

describe('tableOf', () => {
  it('makes a column of each key, nested objects one level down', () => {
    const table = tableOf([
      { id: 'a', Detail: { title: 'T' } },
      { id: 'b', extra: 2 },
    ])
    expect(table?.columns).toEqual(['id', 'Detail.title', 'extra'])
    expect(table?.rows).toEqual([
      ['a', 'T', ''],
      ['b', '', '2'],
    ])
  })

  it('shows at most twenty rows and twelve columns', () => {
    const wide = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`k${i}`, i]),
    )
    const table = tableOf(Array.from({ length: 30 }, () => wide))
    expect(table?.columns).toHaveLength(12)
    expect(table?.rows).toHaveLength(20)
  })

  it('has no table for nothing', () => {
    expect(tableOf([])).toBeUndefined()
    expect(tableOf('x')).toBeUndefined()
  })
})
