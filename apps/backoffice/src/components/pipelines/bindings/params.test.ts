import { english as t } from '../../../../test/english.ts'
import { describe, expect, it } from 'vitest'
import type { ParamSpec } from '../../../composables/engine-types.ts'
import {
  buildParams,
  paramFields,
  paramStates,
  paramsToSave,
  parseText,
  textOf,
  undeclared,
} from './params.ts'

const specs: Record<string, ParamSpec> = {
  pageSize: { type: 'integer', default: 200, description: 'Page size.' },
  sources: {
    type: 'list',
    default: ['Geo', 'GpsInfo'],
    enum: ['Geo', 'GpsInfo', 'LatLon'],
  },
  language: { type: 'string', default: 'en', enum: ['en', 'it'] },
  withTiles: { type: 'boolean', default: true },
  headers: { type: 'object', default: {} },
  ratio: { type: 'number' },
}
const fields = paramFields(specs)
const field = (name: string) => fields.find((item) => item.name === name)!

describe('param fields', () => {
  it('lists the declared params by name with their defaults', () => {
    expect(fields.map((item) => item.name)).toEqual([
      'headers',
      'language',
      'pageSize',
      'ratio',
      'sources',
      'withTiles',
    ])
    expect(field('pageSize')).toMatchObject({ hasDefault: true, default: 200 })
    expect(field('ratio').hasDefault).toBe(false)
    expect(paramFields(undefined)).toEqual([])
  })
})

describe('param states', () => {
  it('marks what the binding sets and shows defaults for the rest', () => {
    const states = paramStates(fields, { pageSize: 50 }, { language: 'it' })
    expect(states.pageSize).toEqual({ override: true, text: '50' })
    expect(states.language).toEqual({ override: false, text: 'it' })
    expect(states.sources).toEqual({ override: false, text: 'Geo\nGpsInfo' })
    expect(states.ratio).toEqual({ override: false, text: '' })
  })

  it('finds params the flow no longer declares', () => {
    expect(undeclared(fields, { pageSize: 1, gone: 2 })).toEqual(['gone'])
  })

  it('writes lists one item per line and objects as JSON', () => {
    expect(textOf(field('sources'), ['A', 'B'])).toBe('A\nB')
    expect(textOf(field('headers'), { a: 1 })).toBe('{\n  "a": 1\n}')
  })
})

describe('parsing', () => {
  it('reads numbers and refuses anything else', () => {
    expect(parseText(t, field('pageSize'), ' 12 ')).toEqual({ value: 12 })
    expect(parseText(t, field('pageSize'), '1.5')).toEqual({
      error: 'Enter a whole number.',
    })
    expect(parseText(t, field('pageSize'), '')).toEqual({
      error: 'Enter a number.',
    })
    expect(parseText(t, field('ratio'), '0.25')).toEqual({ value: 0.25 })
  })

  it('reads a list in order and keeps to the allowed values', () => {
    expect(parseText(t, field('sources'), 'LatLon\n\n Geo ')).toEqual({
      value: ['LatLon', 'Geo'],
    })
    expect(parseText(t, field('sources'), 'Geo\nNope')).toEqual({
      error: 'Nope is not one of Geo, GpsInfo, LatLon.',
    })
  })

  it('reads booleans, choices and objects', () => {
    expect(parseText(t, field('withTiles'), 'false')).toEqual({ value: false })
    expect(parseText(t, field('language'), 'it')).toEqual({ value: 'it' })
    expect(parseText(t, field('language'), 'fr')).toEqual({
      error: 'Choose one of en, it.',
    })
    expect(parseText(t, field('headers'), '{"a": 1}')).toEqual({
      value: { a: 1 },
    })
    expect(parseText(t, field('headers'), '[1]')).toEqual({
      error: 'Enter a JSON object.',
    })
    expect(parseText(t, field('headers'), '{')).toEqual({
      error: 'Enter valid JSON.',
    })
  })
})

describe('building params', () => {
  it('includes only what is overridden', () => {
    const states = paramStates(fields, {})
    states.pageSize = { override: true, text: '10' }
    expect(buildParams(t, fields, states)).toEqual({
      params: { pageSize: 10 },
      errors: {},
    })
  })

  it('reports an invalid override per param', () => {
    const states = paramStates(fields, {})
    states.pageSize = { override: true, text: 'many' }
    states.language = { override: true, text: 'it' }
    const built = buildParams(t, fields, states)
    expect(built.errors).toEqual({ pageSize: 'Enter a number.' })
    expect(built.params).toEqual({ language: 'it' })
  })

  it('ignores an invalid text that is not overridden', () => {
    const states = paramStates(fields, {})
    states.pageSize = { override: false, text: 'many' }
    expect(buildParams(t, fields, states).errors).toEqual({})
  })
})

describe('paramsToSave', () => {
  const fields = paramFields(specs)

  it('sends the own params of the binding back while the declared ones are unknown', () => {
    const existing = { pageSize: 50, language: 'it' }
    expect(paramsToSave(t, false, [], {}, existing)).toEqual({
      params: existing,
      errors: {},
    })
  })

  it('builds the params from the form once the declared ones are known', () => {
    const states = paramStates(fields, { pageSize: 50 })
    expect(paramsToSave(t, true, fields, states, { language: 'it' })).toEqual({
      params: { pageSize: 50 },
      errors: {},
    })
  })
})
