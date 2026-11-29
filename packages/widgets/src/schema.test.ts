// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import { normalizeOptions, parseAttribute } from './schema.ts'
import type { WidgetSchema } from './schema.ts'

const schema: WidgetSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', default: 'Hello', maxLength: 5 },
    zoom: { type: 'number', minimum: 1, maximum: 10, default: 4 },
    mode: { type: 'string', enum: ['a', 'b'], default: 'a' },
    on: { type: 'boolean', default: false },
    tags: {
      type: 'array',
      maxItems: 2,
      default: [],
      items: { type: 'string' },
    },
    rows: {
      type: 'array',
      default: [],
      items: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          n: { type: 'integer', minimum: 0 },
        },
      },
    },
  },
}

describe('normalizeOptions', () => {
  it('fills defaults for an empty input', () => {
    const { options, errors } = normalizeOptions(schema, {})
    expect(options).toEqual({
      title: 'Hello',
      zoom: 4,
      mode: 'a',
      on: false,
      tags: [],
      rows: [],
    })
    expect(errors).toEqual([])
  })

  it('clamps numbers, drops unknown enum values and caps lists, reporting each', () => {
    const { options, errors } = normalizeOptions(schema, {
      zoom: 99,
      mode: 'z',
      tags: ['x', 'y', 'z'],
      title: 'toolong',
      extra: 1,
    })
    expect(options).toMatchObject({
      zoom: 10,
      mode: 'a',
      tags: ['x', 'y'],
      title: 'toolo',
    })
    expect(options).not.toHaveProperty('extra')
    expect(errors).toHaveLength(4)
  })

  it('replaces values of the wrong type with the default instead of throwing', () => {
    const { options, errors } = normalizeOptions(schema, {
      zoom: 'wide',
      on: 'maybe',
      rows: 'nope',
    })
    expect(options).toMatchObject({ zoom: 4, on: false, rows: [] })
    expect(errors.length).toBeGreaterThanOrEqual(3)
  })

  it('normalises array items and reports missing required fields', () => {
    const { options, errors } = normalizeOptions(schema, {
      rows: [{ name: 'a', n: -3 }, { n: 2 }],
    })
    expect(options.rows).toEqual([
      { name: 'a', n: 0 },
      { name: '', n: 2 },
    ])
    expect(errors).toContain('options.rows[1].name is required')
  })

  it('treats a non-object input as empty', () => {
    expect(normalizeOptions(schema, 'x').options.zoom).toBe(4)
    expect(normalizeOptions(schema, null).options.zoom).toBe(4)
  })
})

describe('parseAttribute', () => {
  it.each([
    [{ type: 'number' }, '3.5', 3.5],
    [{ type: 'boolean' }, '', true],
    [{ type: 'boolean' }, 'false', false],
    [{ type: 'array' }, 'a, b ,c', ['a', 'b', 'c']],
    [{ type: 'array' }, '[{"a":1}]', [{ a: 1 }]],
    [{ type: 'array' }, '', []],
    [{ type: 'string' }, 'x', 'x'],
  ] as const)('%j with %j', (type, raw, expected) => {
    expect(parseAttribute(type as never, raw)).toEqual(expected)
  })

  it('returns undefined for broken JSON and absent attributes', () => {
    expect(parseAttribute({ type: 'object' }, '{oops')).toBeUndefined()
    expect(parseAttribute({ type: 'string' }, null)).toBeUndefined()
  })
})
