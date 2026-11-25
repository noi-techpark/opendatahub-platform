import { describe, expect, it } from 'vitest'
import { detailOf, titleOf } from './labels.ts'

describe('detailOf', () => {
  it('names a heading by its title and a text by its first words', () => {
    expect(detailOf('console.section-title', { title: 'Parking' })).toBe(
      'Parking',
    )
    expect(detailOf('console.text', { text: 'Open on weekdays.' })).toBe(
      'Open on weekdays.',
    )
  })

  it('flattens line breaks and shortens a long text', () => {
    const long = detailOf('console.text', {
      text: `one\ntwo ${'x'.repeat(80)}`,
    })
    expect(long.startsWith('one two x')).toBe(true)
    expect(long).toHaveLength(32)
    expect(long.endsWith('…')).toBe(true)
  })

  it('has nothing to add for the other widgets or for empty options', () => {
    expect(detailOf('odh-map-view', { title: 'Parking' })).toBe('')
    expect(detailOf('console.text', {})).toBe('')
    expect(detailOf('console.text', { text: 4 })).toBe('')
  })
})

describe('titleOf', () => {
  it('is the title a person gave a link, without the spaces around it', () => {
    expect(
      titleOf('console.link', { title: '  Stays ', label: 'Hotels' }),
    ).toBe('Stays')
  })

  it('is empty for a link without a title and for the other widgets', () => {
    expect(titleOf('console.link', { label: 'Hotels' })).toBe('')
    expect(titleOf('console.text', { title: 'Stays' })).toBe('')
  })
})
