import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Plugin, ViteDevServer } from 'vite'
import { harness } from '../../test/support.ts'
import { silentCheckFiles, silentCheckPage } from './silent-check-page.ts'

type Middleware = (
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
) => void

function devMiddleware(plugin: Plugin): Middleware {
  let registered: Middleware | undefined
  const configureServer = plugin.configureServer as (s: ViteDevServer) => void
  configureServer({
    middlewares: { use: (fn: Middleware) => (registered = fn) },
  } as unknown as ViteDevServer)
  return registered!
}

function ask(handler: Middleware, url: string) {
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

function built(plugin: Plugin): Record<string, string> {
  const emitted: Record<string, string> = {}
  const generate = plugin.generateBundle as unknown as (this: {
    emitFile: (file: { fileName: string; source: string }) => void
  }) => void
  generate.call({
    emitFile: (file) => (emitted[`/${file.fileName}`] = file.source),
  })
  return emitted
}

describe('the silent check page', () => {
  it('refuses a path it cannot put its script beside', () => {
    expect(() => silentCheckPage({ path: '/silent' })).toThrow(/\.html/)
  })

  it('is written into the build under its fixed names', () => {
    const emitted = built(silentCheckPage())
    expect(Object.keys(emitted).sort()).toEqual([
      '/silent-check-sso.html',
      '/silent-check-sso.js',
    ])
    expect(emitted['/silent-check-sso.html']).toContain(
      '<script src="/silent-check-sso.js">',
    )
  })

  it('is written where the session is told to look, with its script beside it', () => {
    const emitted = built(silentCheckPage({ path: '/auth/silent.html' }))
    expect(Object.keys(emitted).sort()).toEqual([
      '/auth/silent.html',
      '/auth/silent.js',
    ])
    expect(emitted['/auth/silent.html']).toContain(
      '<script src="/auth/silent.js">',
    )
  })

  it('is served by the dev server exactly as the build writes it, and every other path is left to it', () => {
    const plugin = silentCheckPage()
    const handler = devMiddleware(plugin)
    for (const [path, source] of Object.entries(built(plugin))) {
      const served = ask(handler, `${path}?code=c`)
      expect(served.response.end).toHaveBeenCalledWith(source)
    }
    expect(
      ask(handler, '/silent-check-sso.js').headers['Content-Type'],
    ).toContain('text/javascript')
    const other = ask(handler, '/src/main.ts')
    expect(other.next).toHaveBeenCalledOnce()
    expect(other.response.end).not.toHaveBeenCalled()
  })
})

describe('the silent check page and the session', () => {
  afterEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('agree on what the page posts: the check completes with the answer the page script sends', async () => {
    const holder = document.createElement('div')
    vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
      holder.append(...nodes),
    )
    const frameWindow = {} as Window
    vi.spyOn(
      HTMLIFrameElement.prototype,
      'contentWindow',
      'get',
    ).mockReturnValue(frameWindow)
    const context = harness()
    const done = context.session.checkSso({ announce: false })
    await vi.waitFor(() =>
      expect(holder.querySelector('iframe')).not.toBeNull(),
    )
    const request = new URL(holder.querySelector('iframe')!.src)

    const redirect = new URL(request.searchParams.get('redirect_uri')!)
    expect(silentCheckFiles()[redirect.pathname]).toBeDefined()
    redirect.search = `?error=login_required&state=${request.searchParams.get('state')}`
    const script = silentCheckFiles()['/silent-check-sso.js']!.body
    let targetOrigin = ''
    const parent = {
      postMessage: (data: unknown, origin: string) => {
        targetOrigin = origin
        window.dispatchEvent(
          new MessageEvent('message', {
            data,
            origin: window.location.origin,
            source: frameWindow,
          }),
        )
      },
    }
    new Function('parent', 'location', script)(parent, {
      href: redirect.href,
      origin: redirect.origin,
    })
    expect(targetOrigin).toBe(window.location.origin)
    await expect(done).resolves.toBe('signed-out')
  })
})
