import { describe, expect, it } from 'vitest'
import {
  attributesOf,
  keptOptions,
  optionsFromLink,
  storeOptionList,
} from './store-options.ts'

const manifestOptions = [
  {
    key: 'title',
    type: 'text',
    label: 'Title',
    required: true,
    options: { default: 'Cars' },
  },
  { key: 'note', type: 'textarea', label: 'Note', options: { default: '' } },
  {
    key: 'zoom',
    type: 'number',
    label: 'Zoom',
    options: { default: 10, min: 1, max: 18 },
  },
  {
    key: 'language',
    type: 'select',
    label: 'Language',
    options: { values: ['en', 'it', 'de'], default: 'it' },
  },
  {
    key: 'layers',
    type: 'multiselect',
    label: 'Layers',
    options: { values: ['cars', 'stations'], default: 'cars' },
  },
  {
    key: 'showAvailability',
    type: 'bool',
    label: 'Availability',
    options: { default: false },
  },
  { key: 'dark', type: 'null', label: 'Dark', options: {} },
  { key: 'config', type: 'object', label: 'Config', options: {} },
  { key: 'on click', type: 'text', label: 'Bad key', options: { default: '' } },
  { key: 'odd', type: 'colour', label: 'Unknown', options: {} },
]

describe('storeOptionList', () => {
  const list = storeOptionList(manifestOptions)

  it('maps the store option types onto the options form', () => {
    expect(list.schema.properties).toMatchObject({
      title: { type: 'string', title: 'Title', default: 'Cars' },
      note: { type: 'string', 'x-control': 'textarea' },
      zoom: { type: 'number', minimum: 1, maximum: 18, default: 10 },
      language: { type: 'string', enum: ['en', 'it', 'de'], default: 'it' },
      layers: {
        type: 'array',
        items: { enum: ['cars', 'stations'] },
        default: ['cars'],
      },
      showAvailability: { type: 'boolean', default: false },
      dark: { type: 'boolean' },
    })
    expect(list.schema.required).toEqual(['title'])
  })

  it('leaves out objects, unknown types and keys that are not attribute names', () => {
    expect(list.schema.properties).not.toHaveProperty('config')
    expect(list.schema.properties).not.toHaveProperty('on click')
    expect(list.schema.properties).not.toHaveProperty('odd')
  })

  it('reads the strings of a link by the option list', () => {
    expect(
      optionsFromLink(list, {
        title: 'Carsharing',
        layers: 'cars,stations',
        showAvailability: 'true',
        dark: '',
        zoom: '12',
        unknown: 'x',
      }),
    ).toEqual({
      title: 'Carsharing',
      layers: ['cars', 'stations'],
      showAvailability: 'true',
      dark: true,
      zoom: '12',
    })
  })

  it('writes the attributes as the store embed does: lists joined, flags present or absent', () => {
    expect(
      attributesOf(list, {
        title: 'Cars',
        note: '',
        zoom: 12,
        language: 'de',
        layers: ['cars', 'stations'],
        showAvailability: false,
        dark: false,
      }),
    ).toEqual({
      title: 'Cars',
      note: '',
      zoom: '12',
      language: 'de',
      layers: 'cars,stations',
      showAvailability: 'false',
      dark: null,
    })
  })
})

describe('keptOptions', () => {
  it('keeps flat values under attribute-safe keys only', () => {
    expect(
      keptOptions({
        title: 'x',
        zoom: 3,
        on: true,
        layers: ['a', 'b'],
        nested: { a: 1 },
        'bad key': 'y',
        nan: Number.NaN,
      }),
    ).toEqual({ title: 'x', zoom: 3, on: true, layers: ['a', 'b'] })
    expect(keptOptions('x')).toEqual({})
  })
})
