import { describe, expect, it } from 'vitest'
import { frameSource, hostMessageOf, openableUrl } from './messages.ts'

const source = 'opendatahub-widget-host'
const nonce = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('hostMessageOf', () => {
  it('takes the messages of the host page', () => {
    expect(hostMessageOf({ source, type: 'ready' })).toEqual({
      source,
      type: 'ready',
    })
    expect(
      hostMessageOf({ source, type: 'error', nonce, reason: 'load' }),
    ).toEqual({ source, type: 'error', nonce, reason: 'load' })
    expect(
      hostMessageOf({ source, type: 'open', nonce, url: 'https://a.example' }),
    ).toEqual({ source, type: 'open', nonce, url: 'https://a.example' })
  })

  it('drops a message after ready without a nonce, and anything else', () => {
    expect(hostMessageOf({ type: 'ready' })).toBeUndefined()
    expect(
      hostMessageOf({ source, type: 'open', url: 'https://a.example' }),
    ).toBeUndefined()
    expect(
      hostMessageOf({ source, type: 'open', nonce: 'x', url: 'https://a.e' }),
    ).toBeUndefined()
    expect(
      hostMessageOf({ source, type: 'eval', nonce, code: 'x' }),
    ).toBeUndefined()
    expect(
      hostMessageOf({ source, type: 'error', nonce, reason: 'other' }),
    ).toBeUndefined()
    expect(hostMessageOf('ready')).toBeUndefined()
  })
})

describe('openableUrl', () => {
  it('opens web addresses only', () => {
    expect(openableUrl('https://example.org/a')?.href).toBe(
      'https://example.org/a',
    )
    expect(openableUrl('javascript:alert(1)')).toBeUndefined()
    expect(openableUrl('data:text/html,x')).toBeUndefined()
    expect(openableUrl('/relative')).toBeUndefined()
  })
})

describe('frameSource', () => {
  it('names the console origin the host page answers', () => {
    expect(
      frameSource('https://w.example/widget-host', 'https://console.example'),
    ).toBe(
      'https://w.example/widget-host/?parent=https%3A%2F%2Fconsole.example',
    )
  })
})
