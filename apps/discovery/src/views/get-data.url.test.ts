import { serialize } from 'opendatahub-vue-design/url-state'
import { describe, expect, it } from 'vitest'
import { getDataUrl } from './get-data.url.ts'

describe('the URL of the API & download tab', () => {
  it('reads the language of the code', () => {
    expect(getDataUrl.read('?view=python').view).toBe('python')
    expect(getDataUrl.read('?view=java&utm_source=mail').view).toBe('java')
  })

  it('has none for a missing or an unknown language, so the memory can answer', () => {
    expect(getDataUrl.read('').view).toBeUndefined()
    expect(getDataUrl.read('?view=ruby').view).toBeUndefined()
  })

  it('writes the language and keeps every other parameter', () => {
    expect(
      serialize(getDataUrl.write({ view: 'go' }, '?utm_source=mail')),
    ).toBe('utm_source=mail&view=go')
  })

  it('replaces the entry when the language changes', () => {
    expect(
      getDataUrl.diff(
        { view: undefined, way: undefined },
        { view: 'python', way: undefined },
      ).history,
    ).toBe('replace')
  })

  it('reads and writes the way to get the data, dropping one it does not know', () => {
    expect(getDataUrl.read('?way=all&view=go')).toMatchObject({
      way: 'all',
      view: 'go',
    })
    expect(getDataUrl.read('?way=guess').way).toBeUndefined()
    expect(serialize(getDataUrl.write({ way: 'try', view: 'curl' }))).toBe(
      'view=curl&way=try',
    )
    expect(
      getDataUrl.diff(
        { view: undefined, way: undefined },
        { view: undefined, way: 'all' },
      ).history,
    ).toBe('replace')
  })
})
