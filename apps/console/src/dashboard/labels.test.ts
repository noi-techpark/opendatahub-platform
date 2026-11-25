import { describe, expect, it } from 'vitest'
import { detailOf } from './labels.ts'

describe('detailOf', () => {
  it('names a heading by its title, a text by its first words and a link by its title or button', () => {
    expect(detailOf('console.section-title', { title: 'Parking' })).toBe(
      'Parking',
    )
    expect(detailOf('console.text', { text: 'Open on weekdays.' })).toBe(
      'Open on weekdays.',
    )
    expect(
      detailOf('console.databrowser-link', { title: 'Stays', label: 'Hotels' }),
    ).toBe('Stays')
    expect(detailOf('console.databrowser-link', { label: 'Hotels' })).toBe(
      'Hotels',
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
