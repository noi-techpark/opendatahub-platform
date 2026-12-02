import { encodePayload } from '@opendatahub/pin'
import { describe, expect, it } from 'vitest'
import { parseStoreLink, resumableStoreLink } from './store-link.ts'

const id = 'cb25f9ff-de41-4d26-8b90-cf233c3a3b11'

const link = (overrides: Record<string, unknown> = {}) => ({
  v: '1',
  source: 'store',
  id,
  version: 'c577cd12',
  options: encodePayload({ language: 'en', showAvailability: 'true' }),
  ...overrides,
})

describe('parseStoreLink', () => {
  it('reads the widget, its version and the option strings', () => {
    expect(parseStoreLink(link())).toEqual({
      ok: true,
      request: {
        id,
        version: 'c577cd12',
        options: { language: 'en', showAvailability: 'true' },
      },
    })
  })

  it('takes a link without options', () => {
    const query: Record<string, unknown> = link()
    delete query.options
    expect(parseStoreLink(query)).toMatchObject({
      ok: true,
      request: { options: {} },
    })
  })

  it.each([
    [{ script: 'https://evil.example/x.js' }, 'parameters'],
    [{ version: ['c577cd12', 'other1'] }, 'parameters'],
    [{ v: null }, 'parameters'],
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

describe('resumableStoreLink', () => {
  const valid = `/add?${new URLSearchParams({ v: '1', source: 'store', id, version: 'c577cd12' })}`

  it('keeps a well-formed store link of this console', () => {
    expect(resumableStoreLink(valid)).toBe(valid)
  })

  it.each([
    [
      'another origin',
      `//evil.example/add?v=1&source=store&id=${id}&version=c577cd12`,
    ],
    ['an absolute address', `https://evil.example${valid}`],
    [
      'a backslash',
      `/add\\evil.example?v=1&source=store&id=${id}&version=c577cd12`,
    ],
    ['a longer path', `/addx?v=1&source=store&id=${id}&version=c577cd12`],
    ['a line break', `${valid}\n`],
    ['an encoded line break in a value', valid.replace(id, `${id}%0a`)],
    ['a fragment', `${valid}#x`],
    ['another parameter', `${valid}&script=x.js`],
    ['a parameter twice', `${valid}&v=1`],
    ['another page', '/profile?v=1'],
    ['no query', '/add'],
    ['an array', [valid]],
    ['nothing', undefined],
  ])('refuses %s', (_name, value) => {
    expect(resumableStoreLink(value)).toBeUndefined()
  })
})
