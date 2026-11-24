import { describe, expect, it } from 'vitest'
import { filterRows, schemaRows } from './schema.ts'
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
]

describe('schemaRows', () => {
  it('flattens the tree in reading order and records the depth', () => {
    expect(schemaRows(fields).map((row) => [row.path, row.depth])).toEqual([
      ['name', 0],
      ['address', 0],
      ['address.city', 1],
      ['address.zip', 1],
    ])
  })

  it('keeps the profile of each field', () => {
    expect(schemaRows(fields)[1]).toMatchObject({
      type: 'object',
      fillPercentage: 80,
      distinctCount: 3,
      description: '',
    })
  })
})

describe('filterRows', () => {
  const rows = schemaRows(fields)

  it('matches the path and the description without regard to case', () => {
    expect(filterRows(rows, 'CITY').map((row) => row.path)).toEqual([
      'address.city',
    ])
    expect(filterRows(rows, 'display').map((row) => row.path)).toEqual(['name'])
  })

  it('returns every row for an empty query', () => {
    expect(filterRows(rows, '  ')).toBe(rows)
  })
})
