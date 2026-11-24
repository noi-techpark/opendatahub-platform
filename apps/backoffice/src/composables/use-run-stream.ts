import {
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { progressKey } from './engine-progress.ts'
import { SseParser } from './sse.ts'
import type {
  FlowRun,
  LogEntry,
  StepProgress,
  StepProgressEvent,
  StepRunSummary,
} from './engine-types.ts'

export type StreamState =
  'idle' | 'connecting' | 'live' | 'reconnecting' | 'ended' | 'failed'

export interface StreamOptions {
  url: (runId: string) => string
  bearer: () => string
  // Asked when the stream answers 401 with the token it sent; true means the token was renewed and
  // the stream connects again at once.
  onUnauthorized?: (sentToken: string) => Promise<boolean>
  // A failed stream connects again when this changes, such as after a sign-in in place.
  resumeOn?: () => unknown
  fetcher?: typeof fetch
  baseDelay?: number
  maxDelay?: number
  // How long the stream may stay silent before it is dropped and reconnected. The server sends a
  // heartbeat every 15 s, so this is a few missed ones.
  stallAfter?: number
  maxEntries?: number
  onStep?: (summary: StepRunSummary) => void
  onEnd?: (run: FlowRun) => void
}

const fatalStatuses = [401, 403, 404]

// `error` is a code the page words in the person's language, or the network's own message.
export type StreamProblem =
  | { kind: 'refused'; status: number }
  | { kind: 'answered'; status: number }
  | { kind: 'quiet' }
  | { kind: 'message'; message: string }

const quietError = 'quiet'

export function parseStreamError(error: string): StreamProblem {
  const coded = /^(refused|answered):(\d+)$/.exec(error)
  if (coded)
    return {
      kind: coded[1] as 'refused' | 'answered',
      status: Number(coded[2]),
    }
  if (error === quietError) return { kind: 'quiet' }
  return { kind: 'message', message: error }
}

function sleep(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(done, milliseconds)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    signal.addEventListener('abort', done)
  })
}

// Follows one run over server-sent events. EventSource cannot send the bearer header, so this
// reads the stream with fetch and reconnects itself, resuming after the last log `seq` it saw
// through Last-Event-ID; entries are de-duplicated by `seq`, so a replay is harmless.
export function useRunStream(
  runId: MaybeRefOrGetter<string>,
  options: StreamOptions,
) {
  const entries = shallowRef<LogEntry[]>([])
  const progress = ref<Record<string, StepProgress>>({})
  const state = ref<StreamState>('idle')
  const error = ref('')
  const dropped = ref(0)
  const maxEntries = options.maxEntries ?? 5000
  const baseDelay = options.baseDelay ?? 1000
  const maxDelay = options.maxDelay ?? 15_000
  const stallAfter = options.stallAfter ?? 45_000
  let buffer: LogEntry[] = []
  let seen = new Set<number>()
  let lastSeq = 0
  let controller: AbortController | undefined

  function reset() {
    stop()
    buffer = []
    entries.value = []
    progress.value = {}
    seen = new Set()
    lastSeq = 0
    dropped.value = 0
    error.value = ''
    state.value = 'idle'
  }

  function addEntry(entry: LogEntry) {
    if (seen.has(entry.seq)) return
    seen.add(entry.seq)
    lastSeq = Math.max(lastSeq, entry.seq)
    buffer.push(entry)
    if (buffer.length > maxEntries) {
      const removed = buffer.splice(0, buffer.length - maxEntries)
      removed.forEach((item) => seen.delete(item.seq))
      dropped.value += removed.length
    }
  }

  function handle(event: string, data: string) {
    let body: unknown
    try {
      body = JSON.parse(data)
    } catch {
      return false
    }
    if (event === 'log') addEntry(body as LogEntry)
    else if (event === 'progress') {
      const message = body as StepProgressEvent
      progress.value = {
        ...progress.value,
        [progressKey(message.stepId, message.item)]: message.progress,
      }
    } else if (event === 'step') options.onStep?.(body as StepRunSummary)
    else if (event === 'end') {
      options.onEnd?.(body as FlowRun)
      return true
    }
    return false
  }

  // Resolves true when the server sent `end`, false when the stream just closed or was dropped.
  async function read(
    body: ReadableStream<Uint8Array>,
    signal: AbortSignal,
    onBytes: () => void,
  ) {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    const parser = new SseParser()
    const release = () => void reader.cancel().catch(() => undefined)
    signal.addEventListener('abort', release)
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done || signal.aborted) return false
        onBytes()
        let finished = false
        let received = false
        for (const message of parser.push(
          decoder.decode(value, { stream: true }),
        )) {
          received = true
          if (handle(message.event, message.data)) finished = true
        }
        if (received) entries.value = [...buffer]
        if (finished) return true
      }
    } finally {
      signal.removeEventListener('abort', release)
      release()
    }
  }

  async function loop(id: string, signal: AbortSignal) {
    const fetcher = options.fetcher ?? fetch
    let attempt = 0
    let renewals = 0
    while (!signal.aborted) {
      state.value = attempt === 0 ? 'connecting' : 'reconnecting'
      const connection = new AbortController()
      const relay = () => connection.abort()
      signal.addEventListener('abort', relay)
      let stalled = false
      let token = ''
      let watchdog: ReturnType<typeof setTimeout> | undefined
      // A connection that goes silent (a proxy that swallowed the stream, a laptop that slept)
      // never fails by itself; the heartbeat is how a quiet stream is told from a dead one.
      const arm = () => {
        clearTimeout(watchdog)
        watchdog = setTimeout(() => {
          stalled = true
          connection.abort()
        }, stallAfter)
      }
      try {
        const headers: Record<string, string> = {
          Accept: 'text/event-stream',
        }
        token = options.bearer()
        if (token) headers.Authorization = `Bearer ${token}`
        if (lastSeq > 0) headers['Last-Event-ID'] = String(lastSeq)
        arm()
        const response = await fetcher(options.url(id), {
          headers,
          signal: connection.signal,
        })
        if (
          response.status === 401 &&
          options.onUnauthorized &&
          renewals++ === 0 &&
          ((await options.onUnauthorized(token)) || options.bearer() !== token)
        )
          continue
        if (fatalStatuses.includes(response.status)) {
          error.value = `refused:${response.status}`
          state.value = 'failed'
          return
        }
        if (!response.ok || !response.body)
          throw new Error(`answered:${response.status}`)
        state.value = 'live'
        renewals = 0
        const before = lastSeq
        const ended = await read(response.body, connection.signal, arm)
        if (ended) {
          state.value = 'ended'
          error.value = ''
          return
        }
        if (lastSeq !== before) attempt = 0
        if (stalled) error.value = quietError
      } catch (failure) {
        if (signal.aborted) return
        error.value = stalled ? quietError : (failure as Error).message
      } finally {
        clearTimeout(watchdog)
        signal.removeEventListener('abort', relay)
      }
      if (signal.aborted) return
      attempt++
      await sleep(Math.min(maxDelay, baseDelay * 2 ** (attempt - 1)), signal)
    }
  }

  function connect() {
    const id = toValue(runId)
    if (!id) return
    controller?.abort()
    controller = new AbortController()
    void loop(id, controller.signal)
  }

  function stop() {
    controller?.abort()
    controller = undefined
  }

  watch(
    () => toValue(runId),
    () => {
      reset()
      connect()
    },
    { immediate: true },
  )
  if (options.resumeOn)
    watch(options.resumeOn, () => {
      if (state.value === 'failed') connect()
    })
  if (getCurrentScope()) onScopeDispose(stop)

  return { entries, progress, state, error, dropped, connect, stop, reset }
}
