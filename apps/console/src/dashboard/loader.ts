import type { WebcomponentManifest } from './types.ts'

const loading = new Map<string, Promise<void>>()

/**
 * The tag the console injects for a catalogue entry: the immutable module, on the console's own
 * origin or, for a widget of the webcomponent store, at the address its environment names,
 * fetched without credentials and refused by the browser when its SHA-384 differs from the
 * pinned one. Subresource Integrity covers this file and nothing it imports, which is why every
 * widget is one file without imports.
 */
export function scriptFor(manifest: WebcomponentManifest): HTMLScriptElement {
  const script = document.createElement('script')
  script.type = 'module'
  script.src = manifest.url
  script.integrity = manifest.integrity
  script.crossOrigin = 'anonymous'
  script.referrerPolicy = 'no-referrer'
  return script
}

export class WidgetLoadError extends Error {
  readonly tag: string
  /**
   * False when the file ran but defined no element: a module that has been evaluated is not
   * evaluated again by the same document, so only a reload can help.
   */
  readonly retryable: boolean

  constructor(tag: string, retryable = true) {
    super(
      retryable
        ? `${tag} could not be loaded: the file is unreachable or does not match its integrity hash.`
        : `${tag} was loaded but did not define its element.`,
    )
    this.name = 'WidgetLoadError'
    this.tag = tag
    this.retryable = retryable
  }
}

/** Defines the custom element of a widget once; later calls share the first result. A failure can be retried. */
export function loadWidget(manifest: WebcomponentManifest): Promise<void> {
  if (customElements.get(manifest.tag)) return Promise.resolve()
  const pending = loading.get(manifest.tag)
  if (pending) return pending
  const promise = new Promise<void>((resolve, reject) => {
    const script = scriptFor(manifest)
    script.addEventListener('load', () => {
      if (customElements.get(manifest.tag)) resolve()
      else reject(new WidgetLoadError(manifest.tag, false))
    })
    script.addEventListener('error', () => {
      script.remove()
      reject(new WidgetLoadError(manifest.tag))
    })
    document.head.append(script)
  }).catch((error: unknown) => {
    loading.delete(manifest.tag)
    throw error
  })
  loading.set(manifest.tag, promise)
  return promise
}

/**
 * Runs the scripts of a store version in this page, in order, each against its hash: only with
 * `OPENDATAHUB_STORE_WIDGET_ISOLATION=dom`, which production refuses (docs/adr/0001).
 */
export function loadStoreScripts(
  tag: string,
  scripts: { url: string; integrity: string; module: boolean }[],
): Promise<void> {
  if (customElements.get(tag)) return Promise.resolve()
  const pending = loading.get(tag)
  if (pending) return pending
  const promise = scripts
    .reduce(
      (previous, entry) =>
        previous.then(
          () =>
            new Promise<void>((resolve, reject) => {
              const script = document.createElement('script')
              if (entry.module) script.type = 'module'
              script.src = entry.url
              script.integrity = entry.integrity
              script.crossOrigin = 'anonymous'
              script.referrerPolicy = 'no-referrer'
              script.addEventListener('load', () => resolve())
              script.addEventListener('error', () => {
                script.remove()
                reject(new WidgetLoadError(tag))
              })
              document.head.append(script)
            }),
        ),
      Promise.resolve(),
    )
    .then(() => {
      if (!customElements.get(tag)) throw new WidgetLoadError(tag, false)
    })
    .catch((error: unknown) => {
      loading.delete(tag)
      throw error
    })
  loading.set(tag, promise)
  return promise
}
