import { describe, expect, it } from 'vitest'
import { candidateLabel, type RefCandidate } from './references.ts'
import {
  categoryLabel,
  chipText,
  defaultWords,
  referenceWords,
} from './reference-words.ts'

const t = (key: string, values?: Record<string, unknown>) =>
  values
    ? `${key.split('.').slice(-1)[0]}:${Object.values(values).join('|')}`
    : key.split('.').slice(-1)[0]!

describe('reference words', () => {
  it('names the step and the output of a step value', () => {
    expect(referenceWords('steps.fetch.outputs.records', t)).toEqual({
      source: 'fetch',
      name: 'records',
    })
  })

  it('names fields of the flow by their source', () => {
    expect(chipText('distribution.accessURL', t)).toBe(
      'distribution › access URL',
    )
    expect(chipText('params.pageSize', t)).toBe('params › pageSize')
    expect(chipText('feature', t)).toBe('item › feature')
  })

  it('says where an automatic input comes from', () => {
    expect(defaultWords('${distribution.accessURL}', t)).toBe(
      'defaultFrom:distribution|access URL',
    )
    expect(defaultWords('plain', t)).toBe('plain')
  })

  it('knows the categories and passes an unknown one through', () => {
    expect(categoryLabel('fetch', t)).toBe('fetch')
    expect(categoryLabel('other', t)).toBe('other')
  })

  it('says the item of a loop is the item', () => {
    const item: RefCandidate = {
      path: 'feed',
      label: 'feed',
      type: 'any',
      group: 'item',
    }
    expect(candidateLabel(item, t)).toBe('itemOf:feed')
    expect(candidateLabel({ ...item, group: 'params' }, t)).toBe('feed')
  })
})
