import { describe, expect, it } from 'vitest'
import { SseParser } from './sse.ts'

describe('SseParser', () => {
  it('parses events split across chunks', () => {
    const parser = new SseParser()
    expect(parser.push('id: 41\nevent: lo')).toEqual([])
    expect(parser.push('g\ndata: {"a":1}\n')).toEqual([])
    expect(parser.push('\n')).toEqual([
      { id: '41', event: 'log', data: '{"a":1}' },
    ])
  })

  it('handles CRLF, comments, multi-line data and the default event', () => {
    const parser = new SseParser()
    const messages = parser.push(
      ': keep-alive\r\n\r\ndata: one\r\ndata: two\r\n\r\nretry: 3000\nevent: end\ndata: {}\n\n',
    )
    expect(messages).toEqual([
      { event: 'message', data: 'one\ntwo' },
      { event: 'end', data: '{}', retry: 3000 },
    ])
  })

  it('does not leak an id into the next event', () => {
    const parser = new SseParser()
    const [first, second] = parser.push(
      'id: 1\nevent: log\ndata: a\n\nevent: progress\ndata: b\n\n',
    )
    expect(first!.id).toBe('1')
    expect(second!.event).toBe('progress')
  })
})
