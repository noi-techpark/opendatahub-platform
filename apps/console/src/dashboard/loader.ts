import { loadScripts } from './scripts.ts'
import type { PinnedScript } from './scripts.ts'
import type { WebcomponentManifest } from './types.ts'

const loading = new Map<string, Promise<void>>()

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

/**
 * Defines the custom element `tag` once by running its pinned files in this page, in order, each
 * fetched without credentials and refused by the browser when its SHA-384 differs. Subresource
 * Integrity covers each file and nothing it imports, which is why every file is listed. Later
 * calls share the first result; a failure can be retried.
 */
function loadElement(
  tag: string,
  scripts: readonly PinnedScript[],
): Promise<void> {
  if (customElements.get(tag)) return Promise.resolve()
  const pending = loading.get(tag)
  if (pending) return pending
  const promise = loadScripts(document, scripts)
    .then(
      () => {
        if (!customElements.get(tag)) throw new WidgetLoadError(tag, false)
      },
      () => {
        throw new WidgetLoadError(tag)
      },
    )
    .catch((error: unknown) => {
      loading.delete(tag)
      throw error
    })
  loading.set(tag, promise)
  return promise
}

/** Defines a trusted element from the files its manifest pins, as ES modules. */
export const loadWidget = (manifest: WebcomponentManifest): Promise<void> =>
  loadElement(
    manifest.tag,
    manifest.scripts.map((script) => ({ ...script, module: true })),
  )

/**
 * Runs the scripts of an untrusted store version in this page: only with
 * `OPENDATAHUB_STORE_WIDGET_ISOLATION=dom`, which production refuses (docs/adr/0001).
 */
export const loadStoreScripts = loadElement
