import { afterEach, describe, expect, it, vi } from 'vitest'
import { edda, harness } from '../../test/support.ts'
import RegisterPage from './RegisterPage.vue'

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

describe('RegisterPage', () => {
  it('leaves for the registration of Keycloak and comes back to next', async () => {
    const context = harness()
    context.mountShell(RegisterPage, { next: '/collections/a' })
    await vi.waitFor(() => expect(context.navigated).toHaveLength(1))
    const flow = JSON.parse(sessionStorage.getItem('opendatahub-oidc-flow')!)
    expect(flow.next).toBe('/collections/a')
    expect(context.navigated.at(-1)).toContain('prompt=create')
  })

  it('hands a signed-in person on without registering', async () => {
    const context = harness()
    await context.signInAs(edda)
    sessionStorage.clear()
    const wrapper = context.mountShell(RegisterPage)
    await new Promise((resolve) => setTimeout(resolve))
    expect(wrapper.emitted('signed-in')).toEqual([['/']])
    expect(sessionStorage.getItem('opendatahub-oidc-flow')).toBeNull()
  })
})
