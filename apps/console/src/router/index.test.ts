import type { RouteRecordNormalized } from 'vue-router'
import { afterEach, describe, expect, it } from 'vitest'
import { createAppRouter } from './index.ts'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('the console router', () => {
  it.each([
    '/',
    '/profile',
    '/credentials',
    '/credentials/new',
    '/first-access',
  ])(
    'marks %s as a page that needs a session, and opens it as it is',
    async (path) => {
      const router = createAppRouter()
      await router.push(path)
      expect(router.currentRoute.value.path).toBe(path)
      expect(router.currentRoute.value.meta.requiresSignIn).toBe(true)
    },
  )

  it('opens an email confirmation link as it is, under the profile section', async () => {
    const link = '/profile/confirm-email?token=a.b.c'
    const router = createAppRouter()
    await router.push(link)
    expect(router.currentRoute.value.fullPath).toBe(link)
    expect(router.currentRoute.value.meta.section).toBe('profile')
  })

  it.each([
    ['/settings', '/profile'],
    ['/tokens', '/credentials'],
    ['/tokens/new', '/credentials/new'],
  ])('sends the old path %s to %s', async (from, to) => {
    const router = createAppRouter()
    await router.push(from)
    expect(router.currentRoute.value.path).toBe(to)
  })

  it('marks the sidebar section of every page, and keeps the callback on the site frame', async () => {
    const router = createAppRouter()
    await router.push('/credentials/new')
    expect(router.currentRoute.value.meta.section).toBe('credentials')
    await router.push('/auth/callback')
    expect(router.currentRoute.value.meta.frame).toBe('site')
    await router.push('/')
    expect(router.currentRoute.value.meta.frame).toBeUndefined()
  })

  it.each([
    '/pin?v=1&tool=catalog&kind=map&payload=e30',
    '/pin#v=1&tool=catalog&kind=map&payload=e30',
  ])(
    'opens the pin link %s on the dashboard page with its address intact',
    async (link) => {
      const router = createAppRouter()
      await router.push(link)
      expect(router.currentRoute.value.fullPath).toBe(link)
      expect(router.currentRoute.value.matched[0]!.aliasOf?.path).toBe('/')
      expect(router.currentRoute.value.meta.section).toBe('overview')
    },
  )

  it('keeps the same route record when the pin address is cleaned, so the page stays mounted', async () => {
    const router = createAppRouter()
    await router.push('/pin?v=1')
    const original = (record: RouteRecordNormalized) => record.aliasOf ?? record
    const pinRecord = router.currentRoute.value.matched[0]!
    await router.replace('/')
    expect(original(router.currentRoute.value.matched[0]!)).toBe(
      original(pinRecord),
    )
  })

  it('shows the not-found page for any other path', async () => {
    const router = createAppRouter()
    await router.push('/no/such/page')
    expect(router.currentRoute.value.matched).toHaveLength(1)
    expect(router.currentRoute.value.path).toBe('/no/such/page')
  })

  describe('the address of a view', () => {
    it('writes the query as the design system does, so a link reads the same under a router and without one', () => {
      const router = createAppRouter()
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

    it('keeps the query of a dashboard link, so it lands on the same maps', async () => {
      const link = '/?w-1.layers=a,b&w-1.map=11/46.5/11.35'
      const router = createAppRouter()
      await router.push(link)
      expect(router.currentRoute.value.query).toEqual({
        'w-1.layers': 'a,b',
        'w-1.map': '11/46.5/11.35',
      })
    })

    it('leaves the scroll alone for a change of the query only, and restores it on Back', async () => {
      const router = createAppRouter()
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
