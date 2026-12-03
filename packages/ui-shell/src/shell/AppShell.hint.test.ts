import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  appUrls,
  edda,
  harness,
  helpEmail,
  iamUrl,
  type Harness,
} from '../../test/support.ts'
import AppShell from './AppShell.vue'

// A frame in a detached element never loads; the test answers for it.
const holder = document.createElement('div')
const frameWindow = {} as Window

beforeEach(() => {
  vi.spyOn(document.body, 'append').mockImplementation((...nodes) =>
    holder.append(...nodes),
  )
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(
    frameWindow,
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  holder.replaceChildren()
  localStorage.clear()
  sessionStorage.clear()
})

const nonce = 'bm9uY2Utb2YtdGhpcy1zaWduLWlu'
const hinted = { hint: nonce }

function remember(name: string, owner = nonce) {
  localStorage.setItem(
    'opendatahub.identity.name',
    JSON.stringify({ subject: 'user-edda', nonce: owner, name }),
  )
}

function shell(context: Harness) {
  return context.mountShell(AppShell, {
    appName: 'Console',
    config: {
      badge: null,
      iamUrl,
      appUrls,
      helpEmail,
      ssoTimeoutMs: 4_000,
    },
  })
}

const label = (wrapper: ReturnType<typeof shell>) =>
  wrapper.find('button[aria-haspopup="menu"] .sr-only').text()

async function answerCheck(context: Harness, query: string) {
  const done = context.session.checkSso({ announce: false })
  await vi.waitFor(() => expect(holder.querySelector('iframe')).not.toBeNull())
  const state = new URL(holder.querySelector('iframe')!.src).searchParams.get(
    'state',
  )
  window.dispatchEvent(
    new MessageEvent('message', {
      origin: window.location.origin,
      source: frameWindow,
      data: `${window.location.origin}/silent-check-sso.html?${query}&state=${state}`,
    }),
  )
  await done
  await flushPromises()
}

describe('the account corner while a hint says a session is alive', () => {
  it('shows the name this origin remembers at once, and no Log in', () => {
    remember('Edda Editor')
    const wrapper = shell(harness(hinted))
    expect(label(wrapper)).toBe('Account: Edda Editor')
    expect(wrapper.text()).not.toContain('Log in')
  })

  it('does not show a name that was remembered for another sign-in', () => {
    remember('Edda Editor', 'bm9uY2Utb2YtYS1zaWduLWluLWJlZm9yZQ')
    const wrapper = shell(harness(hinted))
    expect(label(wrapper)).toBe('Account:')
  })

  it('shows a badge of the same size without a name when none is remembered', () => {
    const wrapper = shell(harness(hinted))
    expect(label(wrapper)).toBe('Account:')
    expect(wrapper.text()).not.toContain('Log in')
  })

  it('turns into Log in and Register when Keycloak says the session is gone, and forgets the name', async () => {
    remember('Edda Editor')
    const context = harness(hinted)
    const wrapper = shell(context)
    await answerCheck(context, 'error=login_required')
    expect(wrapper.find('button[aria-haspopup="menu"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Log in')
    expect(wrapper.text()).toContain('Register')
    expect(localStorage.getItem('opendatahub.identity.name')).toBeNull()
  })

  it('never shows a name that was remembered for another person once the check finds one', async () => {
    remember('Edda Editor')
    const context = harness(hinted)
    context.answerFor({
      subject: 'user-anna',
      username: 'anna',
      name: 'Anna Author',
      locale: null,
    })
    const wrapper = shell(context)
    await answerCheck(context, 'code=c')
    await vi.waitFor(() => expect(label(wrapper)).toBe('Account: Anna Author'))
  })
})

describe('the account corner without a hint', () => {
  it('offers Log in and Register at once, whatever this origin remembers', () => {
    remember('Edda Editor')
    const wrapper = shell(harness())
    expect(wrapper.text()).toContain('Log in')
    expect(wrapper.find('button[aria-haspopup="menu"]').exists()).toBe(false)
  })

  it('switches to the signed-in corner if the check finds a session after all', async () => {
    const context = harness()
    context.answerFor(edda)
    const wrapper = shell(context)
    await answerCheck(context, 'code=c')
    await vi.waitFor(() => expect(label(wrapper)).toBe('Account: Edda Editor'))
  })
})
