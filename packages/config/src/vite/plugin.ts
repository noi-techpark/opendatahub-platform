import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, type Plugin } from 'vite'
import { rawConfigFromEnv, renderConfigJs } from '../node/index.ts'

export interface DevConfigOptions {
  /** Where `.env.local` lives; the project root by default. */
  envDir?: string
}

type Next = () => void

/**
 * Serves `/config.js` in the dev and preview servers from `OPENDATAHUB_*` values of `.env.local`
 * and the process environment. It does not validate: the app's own startup check names what is
 * missing.
 */
export function openDataHubConfig(options: DevConfigOptions = {}): Plugin {
  let mode = 'development'
  let envDir = options.envDir ?? process.cwd()

  const serve = (
    request: IncomingMessage,
    response: ServerResponse,
    next: Next,
  ) => {
    if (request.url?.split('?')[0] !== '/config.js') {
      next()
      return
    }
    const env = loadEnv(mode, envDir, 'OPENDATAHUB_')
    response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store')
    response.end(renderConfigJs(rawConfigFromEnv(env)))
  }

  return {
    name: 'opendatahub-config',
    configResolved(resolved) {
      mode = resolved.mode
      envDir = options.envDir ?? (resolved.envDir || resolved.root)
    },
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
  }
}
