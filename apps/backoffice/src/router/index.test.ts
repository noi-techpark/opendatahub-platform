import { afterEach, describe, expect, it, vi } from 'vitest'
import { createState } from '@opendatahub/auth'
import { createMemoryHistory } from 'vue-router'
import { mountApp, settle, stubs } from '../../test/support.ts'
import { denialOf } from './denial.ts'
import { createAppRouter, isNavigating } from './index.ts'

let cleanup: (() => void) | undefined
const reload = vi.fn()

afterEach(() => {
  reload.mockClear()
  sessionStorage.clear()
  cleanup?.()
  cleanup = undefined
})

async function open(path: string, roles?: string[], accessFails = false) {
  const mounted = await mountApp(path, { roles, accessFails, reload })
  cleanup = mounted.cleanup
  await settle(4)
  return mounted
}

function navLinks(wrapper: Awaited<ReturnType<typeof open>>['wrapper']) {
  return wrapper
    .findAll('aside nav a[href^="/"]')
    .map((link) => link.attributes('href'))
}

describe('the backoffice router', () => {
  it('opens the first section an editor may use', async () => {
    const { router } = await open('/catalog')
    expect(router.currentRoute.value.path).toBe('/catalog/collections')
  })

  it('lists the catalog and pipeline sections to a person who holds both', async () => {
    const { wrapper } = await open('/catalog/collections')
    expect(navLinks(wrapper)).toEqual([
      '/catalog/collections',
      '/catalog/datasets',
      '/catalog/providers',
      '/catalog/data-services',
      '/catalog/tools',
      '/catalog/timeseries',
      '/catalog/changelog',
      '/catalog/pipelines/flows',
      '/catalog/pipelines/bindings',
      '/catalog/pipelines/datasets',
      '/catalog/pipelines/runs',
      '/catalog/pipelines/queues',
      '/catalog/pipelines/scripts',
    ])
    expect(wrapper.find('aside nav a[aria-current="page"]').text()).toBe(
      'Collections',
    )
  })

  it('shows an editor no pipeline section and a viewer no catalog section', async () => {
    const editor = await open('/catalog/collections', ['catalog-editor'])
    expect(navLinks(editor.wrapper)).not.toContain('/catalog/pipelines/flows')
    editor.cleanup()
    cleanup = undefined
    const viewer = await open('/catalog/pipelines/runs', ['pipeline-viewer'])
    expect(navLinks(viewer.wrapper)).toEqual([
      '/catalog/pipelines/flows',
      '/catalog/pipelines/bindings',
      '/catalog/pipelines/datasets',
      '/catalog/pipelines/runs',
      '/catalog/pipelines/queues',
      '/catalog/pipelines/scripts',
    ])
  })

  it('shows no-access in place to a person without any catalog role', async () => {
    const { wrapper, router } = await open('/catalog/collections?q=park', [])
    expect(router.currentRoute.value.fullPath).toBe(
      '/catalog/collections?q=park',
    )
    expect(wrapper.find('h1').text()).toBe('You have no role in the catalog')
    expect(navLinks(wrapper)).toEqual([])
    expect(wrapper.find('a[href="https://console.example"]').exists()).toBe(
      true,
    )
  })

  it('names the missing role and what the person holds, at the URL asked for', async () => {
    const { wrapper, router } = await open('/catalog/collections?q=park#top', [
      'pipeline-operator',
    ])
    expect(router.currentRoute.value.fullPath).toBe(
      '/catalog/collections?q=park#top',
    )
    expect(wrapper.find('h1').text()).toBe(
      'This page needs a role you do not hold',
    )
    expect(wrapper.text()).toContain('It needs catalog-editor')
    expect(wrapper.text()).toContain('pipeline-operator')
    expect(document.title).toBe('No access · Open Data Hub Backoffice')
  })

  it('leaves the query as it was and has no no-access route', async () => {
    const { router } = await open('/catalog/pipelines/runs?flow=probe', [
      'catalog-editor',
    ])
    expect(router.currentRoute.value.query).toEqual({ flow: 'probe' })
    expect(
      router.getRoutes().some((route) => route.path === '/no-access'),
    ).toBe(false)
    expect(router.resolve('/no-access').matched.at(-1)?.path).toBe(
      '/:path(.*)*',
    )
  })

  it('drops the no-access screen on the next page the person may open', async () => {
    const { wrapper, router } = await open('/catalog/pipelines/runs', [
      'catalog-editor',
    ])
    expect(wrapper.find('h1').text()).toBe(
      'This page needs a role you do not hold',
    )
    await router.push('/catalog/collections')
    await settle(4)
    expect(wrapper.find('h1').text()).toContain('Collections')
  })

  it('says so when the access cannot be read, instead of claiming there is none', async () => {
    const { wrapper, router } = await open(
      '/catalog/collections?q=park',
      undefined,
      true,
    )
    expect(router.currentRoute.value.fullPath).toBe(
      '/catalog/collections?q=park',
    )
    expect(wrapper.find('h1').text()).toBe('Your access could not be checked')
  })

  it('shows no-access at the landing URL itself when no section is open to the person', async () => {
    const { wrapper, router } = await open('/catalog', [])
    expect(router.currentRoute.value.path).toBe('/catalog')
    expect(wrapper.find('h1').text()).toBe('You have no role in the catalog')
  })

  it('writes the query the way a link reads, without scrolling to the top', async () => {
    const { router } = await open('/catalog/pipelines/bindings')
    await router.push({ query: { flow: ['a', 'b'], status: 'failed,running' } })
    expect(router.resolve(router.currentRoute.value).fullPath).toBe(
      '/catalog/pipelines/bindings?flow=a&flow=b&status=failed,running',
    )
  })

  describe('a page opened before the session was held', () => {
    function signedOutRouter() {
      const { session, identity } = stubs({
        signedIn: false,
        roles: ['catalog-editor'],
      })
      const router = createAppRouter(session, identity, createMemoryHistory())
      const hold = () =>
        (session.signedIn as unknown as { set(value: boolean): void }).set(true)
      return { router, hold }
    }

    it('decides the roles once the session is held: the page it asks for is denied, or the landing page opens', async () => {
      const { router, hold } = signedOutRouter()
      await router.push('/catalog/pipelines/runs')
      expect(denialOf(router).value).toBeNull()
      hold()
      await settle(4)
      expect(denialOf(router).value).toEqual({
        reason: 'role',
        role: 'pipeline-viewer',
      })

      const landing = signedOutRouter()
      await landing.router.push('/catalog')
      landing.hold()
      await settle(4)
      expect(landing.router.currentRoute.value.path).toBe(
        '/catalog/collections',
      )
    })

    it('decides it for a navigation that was still opening its page when the session came', async () => {
      const { router, hold } = signedOutRouter()
      let load: () => void = () => undefined
      router.addRoute({
        path: '/catalog/slow',
        meta: { requiresSignIn: true, role: 'pipeline-viewer' },
        component: () =>
          new Promise((resolve) => {
            load = () => resolve({ render: () => null })
          }),
      })
      const opening = router.push('/catalog/slow')
      await settle(2)
      hold()
      await settle(4)
      load()
      await opening
      await settle(4)
      expect(router.currentRoute.value.path).toBe('/catalog/slow')
      expect(denialOf(router).value).toEqual({
        reason: 'role',
        role: 'pipeline-viewer',
      })
    })
  })

  it('publishes the denial of the navigation that ended, not of one replaced while it waited', async () => {
    const { session } = stubs({ roles: ['catalog-editor'] })
    let release: () => void = () => undefined
    const held = [
      {
        clientId: 'opendatahub-catalog',
        label: 'Catalog',
        roles: [{ name: 'catalog-editor', inherited: false }],
      },
    ]
    const status = createState<'idle' | 'ready'>('idle')
    const slow = {
      status,
      data: { get: () => held },
      load: () =>
        new Promise<void>((resolve) => {
          release = () => {
            status.set('ready')
            resolve()
          }
        }),
    }
    const router = createAppRouter(
      session,
      { access: slow } as never,
      createMemoryHistory(),
    )
    const denied = router.push('/catalog/pipelines/runs').catch(() => undefined)
    const allowed = router.push('/catalog/collections')
    await settle(2)
    release()
    await Promise.all([denied, allowed])
    expect(router.currentRoute.value.path).toBe('/catalog/collections')
    expect(denialOf(router).value).toBeNull()
    await router.push('/catalog/pipelines/runs')
    expect(denialOf(router).value).toEqual({
      reason: 'role',
      role: 'pipeline-viewer',
    })
  })

  it('shows the not-found page for an unknown path without asking for roles', async () => {
    const { wrapper, router } = await open('/no/such/page')
    expect(router.currentRoute.value.path).toBe('/no/such/page')
    expect(wrapper.text()).toContain('Page not found')
  })

  it('titles the document with the page and the app', async () => {
    await open('/catalog/datasets')
    expect(document.title).toBe('Datasets · Open Data Hub Backoffice')
  })

  it('loads the target afresh when its route file could not be fetched, once', async () => {
    const { router } = await open('/catalog/collections')
    const failing = () =>
      Promise.reject(
        new TypeError('Failed to fetch dynamically imported module: x'),
      )
    router.addRoute({ path: '/catalog/flaky', component: failing })
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await router.push('/catalog/flaky').catch(() => undefined)
    expect(reload).toHaveBeenCalledExactlyOnceWith('/catalog/flaky')
    expect(log).not.toHaveBeenCalled()
    await router.push('/catalog/flaky').catch(() => undefined)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledTimes(1)
    log.mockRestore()
  })

  it('forgets a path once it loaded, so a later failure of it recovers again', async () => {
    const { router } = await open('/catalog/collections')
    let broken = true
    router.addRoute({
      path: '/catalog/deployed',
      component: () =>
        broken
          ? Promise.reject(
              new TypeError('Failed to fetch dynamically imported module: x'),
            )
          : Promise.resolve({ render: () => null }),
    })
    await router.push('/catalog/deployed').catch(() => undefined)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('opendatahub-backoffice-reloaded')).toContain(
      '/catalog/deployed',
    )
    broken = false
    await router.push('/catalog/deployed')
    expect(router.currentRoute.value.path).toBe('/catalog/deployed')
    expect(
      sessionStorage.getItem('opendatahub-backoffice-reloaded'),
    ).not.toContain('/catalog/deployed')
  })

  it('knows a navigation is pending while a route file loads', async () => {
    const { router } = await open('/catalog/collections')
    let release: () => void = () => undefined
    router.addRoute({
      path: '/catalog/slow',
      component: () =>
        new Promise((resolve) => {
          release = () => resolve({ render: () => null })
        }),
    })
    expect(isNavigating(router)).toBe(false)
    const navigation = router.push('/catalog/slow')
    await vi.waitFor(() => expect(isNavigating(router)).toBe(true))
    release()
    await navigation
    expect(isNavigating(router)).toBe(false)
  })

  it('does not take any other navigation error for a missing file', async () => {
    const { router } = await open('/catalog/collections')
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    router.addRoute({
      path: '/catalog/broken',
      component: () => Promise.reject(new Error('boom')),
    })
    await router.push('/catalog/broken').catch(() => undefined)
    expect(reload).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledTimes(1)
    log.mockRestore()
  })
})
