import { describe, expect, it } from 'vitest'
import {
  MAX_PAYLOAD_CHARS,
  decodePayload,
  encodePayload,
  pinLink,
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
    expect(url.searchParams.get('v')).toBe('1')
    expect(url.searchParams.get('tool')).toBe('catalog')
    expect(url.searchParams.get('kind')).toBe('map')
    expect(decodePayload(url.searchParams.get('payload')!)).toEqual({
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
    expect(link!.startsWith(`${console_}/pin?`)).toBe(true)
  })

  it('refuses a payload over the limit so the tool can offer a smaller pin', () => {
    const big = pinLink(console_, 'catalog', 'map', {
      layers: Array.from({ length: 200 }, (_, index) => `dataset-${index}`),
    })
    expect(big).toBeUndefined()
  })

  it('keeps a link at the limit', () => {
    const fits = pinLink(console_, 'databrowser', 'custom-view', {
      label: 'x',
      dataset: 'mobility/ParkingStation',
      sort: 'a'.repeat(1400),
    })
    expect(fits).toBeDefined()
    expect(
      new URL(fits!).searchParams.get('payload')!.length,
    ).toBeLessThanOrEqual(MAX_PAYLOAD_CHARS)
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
