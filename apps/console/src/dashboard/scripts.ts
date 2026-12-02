/** A script pinned by its hash: loaded without credentials, refused by the browser when it differs. */
export interface PinnedScript {
  url: string
  integrity: string
  /** `type="module"`; a classic script otherwise. */
  module: boolean
}

export function scriptElement(
  doc: Document,
  script: PinnedScript,
): HTMLScriptElement {
  const element = doc.createElement('script')
  if (script.module) element.type = 'module'
  element.src = script.url
  element.integrity = script.integrity
  element.crossOrigin = 'anonymous'
  element.referrerPolicy = 'no-referrer'
  return element
}

export class ScriptLoadError extends Error {
  readonly url: string

  constructor(url: string) {
    super(`${url} could not be loaded or does not match its integrity hash.`)
    this.name = 'ScriptLoadError'
    this.url = url
  }
}

/** Runs the scripts one after another in `doc`; the first that fails stops the rest. */
export async function loadScripts(
  doc: Document,
  scripts: readonly PinnedScript[],
): Promise<void> {
  for (const script of scripts) {
    await new Promise<void>((resolve, reject) => {
      const element = scriptElement(doc, script)
      element.addEventListener('load', () => resolve())
      element.addEventListener('error', () => {
        element.remove()
        reject(new ScriptLoadError(script.url))
      })
      doc.head.append(element)
    })
  }
}
