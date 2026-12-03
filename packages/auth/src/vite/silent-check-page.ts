import type { Plugin } from 'vite'
import { defaultSilentPath } from '../core/session/constants.ts'

export interface SilentFile {
  type: string
  body: string
}

/**
 * The page Keycloak's silent answer ends on and its script, by path. The script posts the page's
 * address to the app that framed it, which `createSilentCheck` (`core/session/silent.ts`) reads;
 * the page runs no inline script because the policy of its response allows only its own files.
 */
export function silentCheckFiles(
  path: string = defaultSilentPath,
): Record<string, SilentFile> {
  if (!path.endsWith('.html')) {
    throw new Error(`The silent page's path must end in .html, not ${path}.`)
  }
  const script = path.replace(/\.html$/, '.js')
  return {
    [path]: {
      type: 'text/html; charset=utf-8',
      body: `<!doctype html>\n<meta charset="utf-8" />\n<title>Open Data Hub</title>\n<script src="${script}"></script>\n`,
    },
    [script]: {
      type: 'text/javascript; charset=utf-8',
      body: 'parent.postMessage(location.href, location.origin)\n',
    },
  }
}

/**
 * Serves the page of the single sign-on check, and its script, in the dev server and writes them
 * into the build under their fixed names (the answer's redirect URI cannot carry a hash).
 * `path` is the session's `silentPath`.
 */
export function silentCheckPage(options: { path?: string } = {}): Plugin {
  const files = silentCheckFiles(options.path)
  return {
    name: 'opendatahub-silent-check-page',
    generateBundle() {
      for (const [path, file] of Object.entries(files)) {
        this.emitFile({
          type: 'asset',
          fileName: path.slice(1),
          source: file.body,
        })
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = files[request.url?.split('?')[0] ?? '']
        if (!file) {
          next()
          return
        }
        response.setHeader('Content-Type', file.type)
        response.setHeader('Cache-Control', 'no-store')
        response.end(file.body)
      })
    },
  }
}
