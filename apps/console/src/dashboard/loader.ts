import { loadScripts } from './scripts.ts'
import type { PinnedScript } from './scripts.ts'
import type { WebcomponentManifest } from './types.ts'

/**
 * `load`: the file is unreachable or its hash differs, so a retry may help. `undefined`: the file
 * ran but defined no element, and a module evaluated once is not evaluated again by the same
 * document. `taken`: something else in the page defined the tag, so the pinned files cannot.
 */
export type WidgetLoadFailure = 'load' | 'undefined' | 'taken'

const messages: Record<WidgetLoadFailure, string> = {
  load: 'could not be loaded: the file is unreachable or does not match its integrity hash.',
  undefined: 'was loaded but did not define its element.',
  taken: 'is defined by something other than its pinned files.',
}

export class WidgetLoadError extends Error {
  readonly tag: string
  readonly reason: WidgetLoadFailure

  constructor(tag: string, reason: WidgetLoadFailure = 'load') {
    super(`${tag} ${messages[reason]}`)
    this.name = 'WidgetLoadError'
    this.tag = tag
    this.reason = reason
  }

  get retryable(): boolean {
    return this.reason === 'load'
  }
}

/** Runs the files in order and reads what they defined; a failure is forgotten, so it can be retried. */
function loadOnce<T>(
  loading: Map<string, Promise<T>>,
  tag: string,
  scripts: readonly PinnedScript[],
  defined: () => T,
): Promise<T> {
  const pending = loading.get(tag)
  if (pending) return pending
  const promise = loadScripts(document, scripts)
    .then(defined, () => {
      throw new WidgetLoadError(tag)
    })
    .catch((error: unknown) => {
      loading.delete(tag)
      throw error
    })
  loading.set(tag, promise)
  return promise
}

const trustedLoads = new Map<string, Promise<CustomElementConstructor>>()
const untrustedLoads = new Map<string, Promise<void>>()

/**
 * Defines a trusted element from the files its manifest pins, as ES modules, each fetched without
 * credentials and refused by the browser when its SHA-384 differs, and resolves with the class
 * those files defined. Subresource Integrity covers each file and nothing it imports, which is why
 * every file is listed. A tag already defined when the first load starts was defined by something
 * else, and is refused: the console gives the person's token only to the class its pins defined.
 */
export function loadWidget(
  manifest: WebcomponentManifest,
): Promise<CustomElementConstructor> {
  const { tag } = manifest
  if (!trustedLoads.has(tag) && customElements.get(tag)) {
    return Promise.reject(new WidgetLoadError(tag, 'taken'))
  }
  return loadOnce(
    trustedLoads,
    tag,
    manifest.scripts.map((script) => ({ ...script, module: true })),
    () => {
      const defined = customElements.get(tag)
      if (!defined) throw new WidgetLoadError(tag, 'undefined')
      return defined
    },
  )
}

/**
 * Runs the scripts of an untrusted store version in this page: only with
 * `OPENDATAHUB_STORE_WIDGET_ISOLATION=dom`, which production refuses (docs/adr/0001). A tag of a
 * trusted widget is refused: an untrusted script must never define a class the console would take
 * for a trusted one.
 */
export function loadStoreScripts(
  tag: string,
  scripts: readonly PinnedScript[],
  trustedTags: ReadonlySet<string>,
): Promise<void> {
  if (trustedTags.has(tag)) {
    return Promise.reject(new WidgetLoadError(tag, 'taken'))
  }
  if (customElements.get(tag)) return Promise.resolve()
  return loadOnce(untrustedLoads, tag, scripts, () => {
    if (!customElements.get(tag)) throw new WidgetLoadError(tag, 'undefined')
  })
}
