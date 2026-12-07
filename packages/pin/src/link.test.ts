import { describe, expect, it } from 'vitest'
import {
  MAX_PAYLOAD_CHARS,
  decodePayload,
  encodePayload,
  pinLink,
  pinParams,
} from './index.ts'

const console_ = 'https://console.opendatahub.com'

describe('pinLink', () => {
  it('builds the contract: version, tool, kind and the payload as base64url JSON', () => {
    const link = pinLink(console_, 'catalog', 'map', {
      title: 'Parking and charging',
      layers: ['parking-sensors'],
    })
    const url = new URL(link!)
    expect(url.origin + url.pathname).toBe(`${console_}/pin`)
    expect(url.search).toBe('')
    const params = new URLSearchParams(url.hash.slice(1))
    expect(params.get('v')).toBe('1')
    expect(params.get('tool')).toBe('catalog')
    expect(params.get('kind')).toBe('map')
    expect(decodePayload(params.get('payload')!)).toEqual({
      title: 'Parking and charging',
      layers: ['parking-sensors'],
    })
  })

  it('accepts a console address with a trailing slash', () => {
    const link = pinLink(`${console_}/`, 'analytics', 'chart', {
      stationType: 'ParkingStation',
      stations: ['105'],
      dataType: 'free',
    })
    expect(link!.startsWith(`${console_}/pin#`)).toBe(true)
  })

  it('refuses a payload over the limit so the tool can offer a smaller pin', () => {
    const big = pinLink(console_, 'catalog', 'map', {
      layers: Array.from({ length: 5000 }, (_, index) => `collection-${index}`),
    })
    expect(big).toBeUndefined()
  })

  it('keeps a link at the limit', () => {
    const fits = pinLink(console_, 'databrowser', 'custom-view', {
      label: 'x',
      dataset: 'mobility/ParkingStation',
      sort: 'a'.repeat((MAX_PAYLOAD_CHARS * 3) / 4 - 100),
    })
    expect(fits).toBeDefined()
    expect(
      pinParams(new URL(fits!)).get('payload')!.length,
    ).toBeLessThanOrEqual(MAX_PAYLOAD_CHARS)
  })
})

describe('pinParams', () => {
  it('reads the parameters of the fragment', () => {
    const link = new URL(
      pinLink(console_, 'catalog', 'map', { layers: ['a'] })!,
    )
    expect(pinParams(link).get('kind')).toBe('map')
  })

  it('reads the query of a link made before the parameters moved to the fragment', () => {
    const link = new URL(
      `${console_}/pin?v=1&tool=catalog&kind=map&payload=e30`,
    )
    expect(pinParams(link).get('tool')).toBe('catalog')
  })

  it('prefers the fragment when a link has both', () => {
    const link = new URL(
      `${console_}/pin?v=1&tool=analytics#v=1&tool=catalog&kind=map&payload=e30`,
    )
    expect(pinParams(link).get('tool')).toBe('catalog')
  })
})

describe('the payload encoding', () => {
  it('round-trips non-ASCII text', () => {
    const payload = { label: 'Hotels in Brixen / Bressanone, Südtirol: più' }
    const encoded = encodePayload(payload)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodePayload(encoded)).toEqual(payload)
  })

  it.each([
    ['characters outside base64url', 'e30+/='],
    ['invalid UTF-8', '_w'],
    ['text that is not JSON', 'bm90IGpzb24'],
  ])('throws on %s', (_name, encoded) => {
    expect(() => decodePayload(encoded)).toThrow()
  })
})
