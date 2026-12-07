import type { WidgetSchema } from '@opendatahub/widgets/core'
import { describe, expect, it } from 'vitest'
import { manifestById } from './manifests.ts'
import { editableFields } from './options.ts'

const schema: WidgetSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    url: { type: 'string' },
    note: { type: 'string', 'x-advanced': true },
    secret: { type: 'string', 'x-hidden': true },
    from: { type: 'string', 'x-pinned': true },
    stations: { type: 'array', 'x-replaced-by': 'series' },
    series: { type: 'array', 'x-advanced': true },
  },
}

const names = (fields: ReturnType<typeof editableFields>) =>
  fields.map(([name]) => name)

describe('editableFields', () => {
  it('leaves out what only an embedder or a pin sets', () => {
    expect(names(editableFields(schema, {}))).toEqual([
      'title',
      'url',
      'note',
      'stations',
      'series',
    ])
  })

  it('leaves out what a pinned option has taken the place of', () => {
    expect(names(editableFields(schema, { series: [{}] }))).not.toContain(
      'stations',
    )
  })

  it('splits what the widget cannot do without from the rest by the schema alone', () => {
    expect(names(editableFields(schema, {}, { part: 'basic' }))).toEqual([
      'title',
      'url',
      'stations',
    ])
    expect(names(editableFields(schema, {}, { part: 'advanced' }))).toEqual([
      'note',
      'series',
    ])
  })

  it('leaves out the options a pin owns', () => {
    expect(
      names(editableFields(schema, {}, { part: 'basic', exclude: ['url'] })),
    ).toEqual(['title', 'stations'])
  })
})

describe('what the widgets keep for Advanced', () => {
  const split = (id: string) => {
    const manifest = manifestById(id)!
    return {
      basic: names(editableFields(manifest.options, {}, { part: 'basic' })),
      advanced: names(
        editableFields(manifest.options, {}, { part: 'advanced' }),
      ),
    }
  }

  it('asks a link for its title and address, and keeps the description and the button label back', () => {
    expect(split('console.link')).toEqual({
      basic: ['title', 'url'],
      advanced: ['description', 'label'],
    })
  })

  it('asks a section title for its title, and keeps the line under it back', () => {
    expect(split('console.section-title')).toEqual({
      basic: ['title'],
      advanced: ['description'],
    })
  })

  it('asks a text for its words', () => {
    expect(split('console.text')).toEqual({ basic: ['text'], advanced: [] })
  })

  it('asks a chart for what it draws and over which period, and keeps the grouping back', () => {
    expect(split('odh-timeseries-chart')).toEqual({
      basic: ['title', 'stationType', 'stations', 'dataType', 'period'],
      advanced: ['aggregation', 'statistic'],
    })
  })

  it('asks a map for its title only: the collections, the view and the looks have defaults', () => {
    const { basic, advanced } = split('odh-map-view')
    expect(basic).toEqual(['title'])
    expect(advanced).toContain('layers')
    expect(advanced).toContain('zoom')
  })
})
