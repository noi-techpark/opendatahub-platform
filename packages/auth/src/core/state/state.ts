export type Listener<T> = (value: T) => void

/** A value that can be read and followed; a listener is called on change, never on subscribe. */
export interface Readable<T> {
  get(): T
  subscribe(listener: Listener<T>): () => void
}

export interface State<T> extends Readable<T> {
  set(value: T): void
}

export function createState<T>(initial: T): State<T> {
  let value = initial
  const listeners = new Set<Listener<T>>()
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return
      value = next
      listeners.forEach((listener) => listener(next))
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** A view of one part of a value; its listeners hear only changes of that part. */
export function derived<T, U>(
  source: Readable<T>,
  select: (value: T) => U,
): Readable<U> {
  return {
    get: () => select(source.get()),
    subscribe(listener) {
      let last = select(source.get())
      return source.subscribe((value) => {
        const next = select(value)
        if (Object.is(next, last)) return
        last = next
        listener(next)
      })
    },
  }
}
