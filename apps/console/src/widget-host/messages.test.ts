import { describe, expect, it } from 'vitest'
import { frameSource, hostMessageOf, openableUrl } from './messages.ts'

const source = 'opendatahub-widget-host'

describe('hostMessageOf', () => {
  it('takes the messages of the host page', () => {
    expect(hostMessageOf({ source, type: 'ready' })).toEqual({
      source,
      type: 'ready',
    })
    expect(hostMessageOf({ source, type: 'size', height: 320 })).toEqual({
      source,
      type: 'size',
      height: 320,
    })
    expect(
      hostMessageOf({ source, type: 'error', reason: 'load' }),
    ).toMatchObject({
      reason: 'load',
    })
  })

  it('drops anything else', () => {
    expect(hostMessageOf({ type: 'ready' })).toBeUndefined()
    expect(hostMessageOf({ source, type: 'eval', code: 'x' })).toBeUndefined()
    expect(hostMessageOf({ source, type: 'size', height: -1 })).toBeUndefined()
    expect(
      hostMessageOf({ source, type: 'error', reason: 'other' }),
    ).toBeUndefined()
    expect(hostMessageOf('ready')).toBeUndefined()
  })
})

describe('openableUrl', () => {
  it('opens web addresses only', () => {
    expect(openableUrl('https://example.org/a')).toBe('https://example.org/a')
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
