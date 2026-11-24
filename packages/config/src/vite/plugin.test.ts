import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import { openDataHubConfig } from './plugin.ts'

type Middleware = (
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
) => void

const directories: string[] = []

afterEach(() => {
  directories.splice(0).forEach((dir) => rmSync(dir, { recursive: true }))
})

function middleware(envFile: string): Middleware {
  const dir = mkdtempSync(join(tmpdir(), 'opendatahub-vite-'))
  directories.push(dir)
  writeFileSync(join(dir, '.env.local'), envFile)
  const plugin = openDataHubConfig()
  const configResolved = plugin.configResolved as (c: ResolvedConfig) => void
  configResolved({ mode: 'development', envDir: dir } as ResolvedConfig)
  let registered: Middleware | undefined
  const configureServer = plugin.configureServer as (s: ViteDevServer) => void
  configureServer({
    middlewares: { use: (fn: Middleware) => (registered = fn) },
  } as unknown as ViteDevServer)
  return registered!
}

function answer(handler: Middleware, url: string) {
  const headers: Record<string, string> = {}
  const response = {
    setHeader: (name: string, value: string) => (headers[name] = value),
    end: vi.fn(),
  }
  const next = vi.fn()
  handler(
    { url } as IncomingMessage,
    response as unknown as ServerResponse,
    next,
  )
  return { headers, response, next }
}

describe('the dev server plugin', () => {
  it('serves /config.js from the OPENDATAHUB_ values of .env.local', () => {
    const handler = middleware(
      'OPENDATAHUB_ENVIRONMENT=local\nOPENDATAHUB_KEYCLOAK_REALM=noi\nUNRELATED=1\n',
    )
    const { headers, response, next } = answer(handler, '/config.js?t=1')
    expect(next).not.toHaveBeenCalled()
    expect(headers['Content-Type']).toContain('text/javascript')
    expect(headers['Cache-Control']).toBe('no-store')
    const source = response.end.mock.calls[0]![0] as string
    const sandbox: { __OPENDATAHUB_CONFIG__?: Record<string, unknown> } = {}
    vm.runInNewContext(source, { window: sandbox })
    expect(sandbox.__OPENDATAHUB_CONFIG__?.environment).toBe('local')
    expect(source).not.toContain('UNRELATED')
  })

  it('leaves every other path to the dev server', () => {
    const { next, response } = answer(middleware(''), '/src/main.ts')
    expect(next).toHaveBeenCalledOnce()
    expect(response.end).not.toHaveBeenCalled()
  })
})
