export interface SseMessage {
  id?: string
  event: string
  data: string
  retry?: number
}

// Incremental parser of a text/event-stream; feed it decoded chunks as they arrive.
export class SseParser {
  private buffer = ''
  private event = ''
  private id: string | undefined
  private retry: number | undefined
  private data: string[] = []

  push(chunk: string): SseMessage[] {
    this.buffer += chunk
    const messages: SseMessage[] = []
    const lines = this.buffer.split(/\r\n|\n|\r/)
    this.buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line === '') {
        const message = this.dispatch()
        if (message) messages.push(message)
        continue
      }
      this.field(line)
    }
    return messages
  }

  private field(line: string) {
    if (line.startsWith(':')) return
    const colon = line.indexOf(':')
    const name = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (name === 'event') this.event = value
    else if (name === 'data') this.data.push(value)
    else if (name === 'id') this.id = value
    else if (name === 'retry' && /^\d+$/.test(value)) this.retry = Number(value)
  }

  private dispatch(): SseMessage | undefined {
    const message =
      this.data.length || this.event
        ? {
            event: this.event || 'message',
            data: this.data.join('\n'),
            ...(this.id !== undefined ? { id: this.id } : {}),
            ...(this.retry !== undefined ? { retry: this.retry } : {}),
          }
        : undefined
    this.event = ''
    this.data = []
    this.retry = undefined
    return message
  }
}
