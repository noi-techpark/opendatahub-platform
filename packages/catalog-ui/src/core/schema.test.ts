import { describe, expect, it } from 'vitest'
import { schemaFacts, schemaRows, schemaView, usesWildcards } from './schema.ts'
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

const none = { query: '', hideEmpty: false, hideDeprecated: false }

describe('schemaRows details', () => {
  it('carries the deprecated flag of the field only, and the top values as text', () => {
    const rows = schemaRows([
      leaf('old', {
        deprecated: true,
        topValues: [
          { value: 7, count: 4 },
          { value: true, count: 1 },
        ],
        children: [leaf('old.child')],
        type: 'object',
      }),
    ])
    expect(rows[0]).toMatchObject({
      deprecated: true,
      topValues: [
        { value: '7', count: 4 },
        { value: 'true', count: 1 },
      ],
    })
    expect(rows[1]!.deprecated).toBeUndefined()
  })

  it('names list elements and map keys inside their parent', () => {
    const rows = schemaRows([
      leaf('Items', {
        type: 'array',
        children: [
          leaf('Items[]', {
            type: 'object',
            children: [leaf('Items[].Name')],
          }),
        ],
      }),
      leaf('Title', { type: 'object', children: [leaf('Title.*')] }),
    ])
    expect(rows.map((row) => row.name)).toEqual([
      'Items',
      '[]',
      'Name',
      'Title',
      '*',
    ])
  })
})

describe('schemaFacts', () => {
  it('counts the fields, those with data, those without and the deprecated ones', () => {
    const rows = schemaRows([
      leaf('a'),
      leaf('b', { fillPercentage: 0 }),
      leaf('c', { deprecated: true, fillPercentage: 0 }),
    ])
    expect(schemaFacts(rows)).toEqual({
      fields: 3,
      withData: 1,
      empty: 2,
      deprecated: 1,
    })
  })
})

describe('schemaView', () => {
  const tree = schemaRows([
    leaf('name', {
      description: 'Display name',
      topValues: [{ value: 'Bolzano', count: 9 }],
    }),
    leaf('address', {
      type: 'object',
      children: [
        leaf('address.city'),
        leaf('address.zip', { fillPercentage: 0 }),
      ],
    }),
    leaf('old', {
      deprecated: true,
      type: 'object',
      children: [leaf('old.child')],
    }),
    leaf('blank', { fillPercentage: 0 }),
  ])
  const ids = (view: { rows: { id: string }[] }) =>
    view.rows.map((row) => row.id)

  it('is every row without a text or a filter', () => {
    expect(schemaView(tree, none).rows).toEqual(tree)
  })

  it('keeps a matching field with the fields that lead to it, and matches the description and the values', () => {
    expect(ids(schemaView(tree, { ...none, query: 'CITY' }))).toEqual([
      'address',
      'address.city',
    ])
    expect(ids(schemaView(tree, { ...none, query: 'display' }))).toEqual([
      'name',
    ])
    expect(ids(schemaView(tree, { ...none, query: 'bolz' }))).toEqual(['name'])
  })

  it('hides fields without data, or deprecated ones, with the fields nested in a hidden one', () => {
    expect(ids(schemaView(tree, { ...none, hideEmpty: true }))).toEqual([
      'name',
      'address',
      'address.city',
      'old',
      'old.child',
    ])
    expect(ids(schemaView(tree, { ...none, hideDeprecated: true }))).toEqual([
      'name',
      'address',
      'address.city',
      'address.zip',
      'blank',
    ])
  })

  it('counts the matches a filter keeps out of view', () => {
    const view = schemaView(tree, { ...none, query: 'zip', hideEmpty: true })
    expect(ids(view)).toEqual([])
    expect(view).toMatchObject({ matches: 0, hiddenMatches: 1 })
    expect(
      schemaView(tree, { ...none, query: 'address', hideEmpty: true }),
    ).toMatchObject({ matches: 2, hiddenMatches: 1 })
  })

  it('shows the field a link points at, and the fields that lead to it, whatever a filter says', () => {
    const view = schemaView(tree, {
      ...none,
      hideEmpty: true,
      hideDeprecated: true,
      field: 'address.zip',
    })
    expect(ids(view)).toEqual([
      'name',
      'address',
      'address.city',
      'address.zip',
    ])
    const hiddenParent = schemaView(tree, {
      ...none,
      hideDeprecated: true,
      field: 'old.child',
    })
    expect(ids(hiddenParent)).toContain('old.child')
    expect(ids(hiddenParent)).toContain('old')
  })
})

describe('usesWildcards', () => {
  it('is true for a wildcard key or an array element path, false otherwise', () => {
    expect(usesWildcards(schemaRows([leaf('values.*')]))).toBe(true)
    expect(usesWildcards(schemaRows([leaf('items[].id')]))).toBe(true)
    expect(usesWildcards(schemaRows(fields))).toBe(false)
  })
})
