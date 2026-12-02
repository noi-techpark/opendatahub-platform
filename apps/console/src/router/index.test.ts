import { createState } from '@opendatahub/auth'
import { isNavigationFailure } from 'vue-router'
import type { RouteRecordNormalized } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from './index.ts'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  sessionStorage.clear()
})

function setup(signedIn: boolean, resumed: boolean) {
  const resume = vi.fn(async () => resumed)
  const router = createAppRouter({ signedIn: createState(signedIn), resume })
  return { router, resume }
}

describe('the console router', () => {
  it('asks Keycloak for a session before it shows the overview', async () => {
    const { router, resume } = setup(false, false)
    await router.push('/')
    expect(resume).toHaveBeenCalledExactlyOnceWith('/')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it.each(['/profile', '/credentials', '/credentials/new', '/first-access'])(
    'asks for a session before it shows %s',
    async (path) => {
      const { router, resume } = setup(false, false)
      await router.push(path)
      expect(resume).toHaveBeenCalledExactlyOnceWith(path)
      expect(router.currentRoute.value.path).toBe(path)
    },
  )

  it('asks for a session before it confirms an email address, and comes back to the same link', async () => {
    const link = '/profile/confirm-email?token=a.b.c'
    const { router, resume } = setup(false, false)
    await router.push(link)
    expect(resume).toHaveBeenCalledExactlyOnceWith(link)
    expect(router.currentRoute.value.path).toBe('/profile/confirm-email')
    expect(router.currentRoute.value.meta.section).toBe('profile')
  })

  it.each([
    ['/settings', '/profile'],
    ['/tokens', '/credentials'],
    ['/tokens/new', '/credentials/new'],
  ])('sends the old path %s to %s', async (from, to) => {
    const { router } = setup(true, false)
    await router.push(from)
    expect(router.currentRoute.value.path).toBe(to)
  })

  it('marks the sidebar section of every page, and keeps the callback on the site frame', async () => {
    const { router } = setup(true, false)
    await router.push('/credentials/new')
    expect(router.currentRoute.value.meta.section).toBe('credentials')
    await router.push('/auth/callback')
    expect(router.currentRoute.value.meta.frame).toBe('site')
    await router.push('/')
    expect(router.currentRoute.value.meta.frame).toBeUndefined()
  })

  it('stays where it is while the page is being left for Keycloak', async () => {
    const { router } = setup(false, true)
    const failure = await router.push('/')
    expect(isNavigationFailure(failure)).toBe(true)
    expect(router.currentRoute.value.matched).toHaveLength(0)
  })

  it('does not ask a signed-in person', async () => {
    const { router, resume } = setup(true, false)
    await router.push('/')
    expect(resume).not.toHaveBeenCalled()
  })

  it('opens a pin link on the dashboard page after one silent try at a session, so a visitor sees what is pinned first', async () => {
    const link = '/pin?v=1&tool=catalog&kind=map&payload=e30'
    const { router, resume } = setup(false, false)
    await router.push(link)
    expect(resume).toHaveBeenCalledExactlyOnceWith(link)
    expect(router.currentRoute.value.path).toBe('/pin')
    expect(router.currentRoute.value.matched[0]!.aliasOf?.path).toBe('/')
    expect(router.currentRoute.value.meta.section).toBe('overview')
  })

  it('leaves for Keycloak to answer a pin link silently, and asks only once when it comes back signed out', async () => {
    const link = '/pin?v=1&tool=catalog&kind=map&payload=e30'
    const first = setup(false, true)
    expect(isNavigationFailure(await first.router.push(link))).toBe(true)
    expect(first.resume).toHaveBeenCalledOnce()
    // The silent answer was "no session": the page is opened again at the same link.
    const second = setup(false, true)
    await second.router.push(link)
    expect(second.resume).not.toHaveBeenCalled()
    expect(second.router.currentRoute.value.path).toBe('/pin')
  })

  it('asks Keycloak about a pin link with its fragment, so the payload comes back with the person', async () => {
    const link = '/pin#v=1&tool=catalog&kind=map&payload=e30'
    const { router, resume } = setup(false, false)
    await router.push(link)
    expect(resume).toHaveBeenCalledExactlyOnceWith(link)
    expect(router.currentRoute.value.fullPath).toBe(link)
  })

  it('does not ask for a session for a pin link when one is held', async () => {
    const { router, resume } = setup(true, false)
    await router.push('/pin?v=1&tool=catalog&kind=map&payload=e30')
    expect(resume).not.toHaveBeenCalled()
  })

  it('keeps the same route record when the pin address is cleaned, so the page stays mounted', async () => {
    const { router } = setup(true, false)
    await router.push('/pin?v=1')
    const original = (record: RouteRecordNormalized) => record.aliasOf ?? record
    const pinRecord = router.currentRoute.value.matched[0]!
    await router.replace('/')
    expect(original(router.currentRoute.value.matched[0]!)).toBe(
      original(pinRecord),
    )
  })

  it('does not ask on the callback page, which completes the sign-in', async () => {
    const { router, resume } = setup(false, false)
    await router.push('/auth/callback')
    expect(resume).not.toHaveBeenCalled()
  })

  it('shows the not-found page for any other path', async () => {
    const { router, resume } = setup(false, false)
    await router.push('/no/such/page')
    expect(resume).not.toHaveBeenCalled()
    expect(router.currentRoute.value.matched).toHaveLength(1)
    expect(router.currentRoute.value.path).toBe('/no/such/page')
  })

  describe('the address of a view', () => {
    it('writes the query as the design system does, so a link reads the same under a router and without one', () => {
      const { router } = setup(true, false)
      expect(
        router.resolve({
          path: '/',
          query: {
            'w-1.layers': 'a,b',
            'w-1.map': '11/46.5/11.35',
            'w-1.sel': 'a:1',
          },
        }).fullPath,
      ).toBe('/?w-1.layers=a,b&w-1.map=11/46.5/11.35&w-1.sel=a:1')
    })

    it('carries the query to the sign-in and back, so a dashboard link lands on the same maps', async () => {
      const link = '/?w-1.layers=a,b&w-1.map=11/46.5/11.35'
      const { router, resume } = setup(false, false)
      await router.push(link)
      expect(resume).toHaveBeenCalledExactlyOnceWith(link)
      expect(router.currentRoute.value.query).toEqual({
        'w-1.layers': 'a,b',
        'w-1.map': '11/46.5/11.35',
      })
    })

    it('leaves the scroll alone for a change of the query only, and restores it on Back', async () => {
      const { router } = setup(true, false)
      await router.push('/credentials')
      const from = router.currentRoute.value
      const resolved = (path: string) =>
        router.resolve(path) as unknown as typeof from
      const same = resolved('/credentials?x=1')
      const other = resolved('/profile')
      const scroll = router.options.scrollBehavior!
      expect(await scroll(same, from, null)).toBe(false)
      expect(await scroll(other, from, null)).toEqual({ top: 0 })
      expect(await scroll(other, from, { left: 0, top: 120 })).toEqual({
        left: 0,
        top: 120,
      })
      expect(
        await scroll(resolved('/credentials#tokens'), other, null),
      ).toEqual({
        el: '#tokens',
      })
    })
  })
})
