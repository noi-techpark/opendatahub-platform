import { describe, expect, it } from 'vitest'
import { filterRows, schemaRows, usesWildcards } from './schema.ts'
import type { SchemaField } from './types.ts'

const leaf = (path: string, over: Partial<SchemaField> = {}): SchemaField => ({
  path,
  type: 'string',
  fillPercentage: 100,
  distinctCount: 3,
  topValues: [],
  ...over,
})

const fields: SchemaField[] = [
  leaf('name', { description: 'Display name' }),
  leaf('address', {
    type: 'object',
    fillPercentage: 80,
    children: [leaf('address.city'), leaf('address.zip')],
  }),
  leaf('empty', { type: 'object' }),
]

describe('schemaRows', () => {
  it('flattens the tree in reading order, naming each field inside its parent', () => {
    expect(
      schemaRows(fields).map((row) => [
        row.id,
        row.name,
        row.parent,
        row.group,
      ]),
    ).toEqual([
      ['name', 'name', undefined, undefined],
      ['address', 'address', undefined, 'object'],
      ['address.city', 'city', 'address', undefined],
      ['address.zip', 'zip', 'address', undefined],
      ['empty', 'empty', undefined, undefined],
    ])
  })

  it('makes a group of a field with children only, so an empty object keeps its profile', () => {
    expect(schemaRows(fields).at(-1)).toMatchObject({
      type: 'object',
      nullPercent: 0,
      distinct: 3,
    })
  })

  it('turns the fill into the share of nulls, to one decimal', () => {
    const rows = schemaRows([
      leaf('a', { fillPercentage: 80 }),
      leaf('b', { fillPercentage: 49.95 }),
      leaf('c', { fillPercentage: 99.7 }),
    ])
    expect(rows.map((row) => row.nullPercent)).toEqual([20, 50.1, 0.3])
  })
})

describe('filterRows', () => {
  const rows = schemaRows(fields)

  it('keeps a matching field with the groups that lead to it', () => {
    expect(filterRows(rows, 'CITY').map((row) => row.id)).toEqual([
      'address',
      'address.city',
    ])
  })

  it('matches the description, and does not keep a group for its own name alone', () => {
    expect(filterRows(rows, 'display').map((row) => row.id)).toEqual(['name'])
    expect(filterRows(rows, 'address').map((row) => row.id)).toEqual([
      'address',
      'address.city',
      'address.zip',
    ])
  })

  it('returns every row for an empty query', () => {
    expect(filterRows(rows, '  ')).toBe(rows)
  })
})

describe('usesWildcards', () => {
  it('is true for a wildcard key or an array element path, false otherwise', () => {
    expect(usesWildcards(schemaRows([leaf('values.*')]))).toBe(true)
    expect(usesWildcards(schemaRows([leaf('items[*].id')]))).toBe(true)
    expect(usesWildcards(schemaRows(fields))).toBe(false)
  })
})
