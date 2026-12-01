import { encodePayload } from '@opendatahub/pin'
import { describe, expect, it } from 'vitest'
import { parseStoreLink } from './store-link.ts'

const id = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'

const link = (overrides: Record<string, string> = {}) =>
  new URLSearchParams({
    v: '1',
    source: 'store',
    id,
    version: 'c577cd12',
    options: encodePayload({ language: 'en', showAvailability: 'true' }),
    ...overrides,
  })

describe('parseStoreLink', () => {
  it('reads the widget, its version and the option strings, and nothing else', () => {
    expect(
      parseStoreLink(link({ script: 'https://evil.example/x.js' })),
    ).toEqual({
      ok: true,
      request: {
        id,
        version: 'c577cd12',
        options: { language: 'en', showAvailability: 'true' },
      },
    })
  })

  it('takes a link without options', () => {
    const params = link()
    params.delete('options')
    expect(parseStoreLink(params)).toMatchObject({
      ok: true,
      request: { options: {} },
    })
  })

  it.each([
    [{ v: '2' }, 'unsupported-version'],
    [{ source: 'pin' }, 'not-store'],
    [{ id: 'carsharing' }, 'id'],
    [{ version: 'latest' }, 'version'],
    [{ version: '../x' }, 'version'],
    [{ options: 'not base64!' }, 'options'],
    [{ options: encodePayload(['en']) }, 'options'],
    [{ options: encodePayload({ zoom: 10 }) }, 'options'],
    [{ options: 'A'.repeat(2049) }, 'too-large'],
  ])('refuses %o as %s', (overrides, failure) => {
    expect(parseStoreLink(link(overrides))).toEqual({ ok: false, failure })
  })
})
