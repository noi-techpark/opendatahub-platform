import { createState } from '@opendatahub/auth'
import { isNavigationFailure } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from './index.ts'

afterEach(() => window.history.replaceState(null, '', '/'))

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

  it.each(['/settings', '/tokens', '/tokens/new', '/first-access'])(
    'asks for a session before it shows %s',
    async (path) => {
      const { router, resume } = setup(false, false)
      await router.push(path)
      expect(resume).toHaveBeenCalledExactlyOnceWith(path)
      expect(router.currentRoute.value.path).toBe(path)
    },
  )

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
})
