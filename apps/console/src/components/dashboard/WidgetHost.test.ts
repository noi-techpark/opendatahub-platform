import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, catalogAccess } from '../../../test/support.ts'
import type { WebcomponentManifest } from '../../dashboard/types.ts'
import { WidgetLoadError } from '../../dashboard/loader.ts'
import WidgetHost from './WidgetHost.vue'

const gated: WebcomponentManifest = {
  source: 'webcomponent',
  id: 'odh-gated',
  tag: 'odh-gated',
  version: '1.0.0',
  url: '/widgets/odh-gated@1.0.0.js',
  integrity: 'sha384-x',
  title: 'Gated widget',
  description: '',
  category: 'charts',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 2, h: 2 },
  requiredRole: 'opendatahub-catalog:catalog-editor',
  options: { type: 'object', properties: {} },
}

const loadWidget = vi.hoisted(() => vi.fn())

vi.mock('../../dashboard/loader.ts', async (original) => ({
  ...(await original<typeof import('../../dashboard/loader.ts')>()),
  loadWidget,
}))
vi.mock('../../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../../dashboard/manifests.ts')>()
  return {
    ...real,
    manifestById: (id: string) =>
      id === 'odh-gated' ? gated : real.manifestById(id),
  }
})

beforeEach(() => {
  loadWidget.mockReset()
  loadWidget.mockReturnValue(new Promise<void>(() => undefined))
})

async function host(type: string, roles: boolean) {
  const wrapper = mount(WidgetHost, {
    props: { widget: { type, options: {} } },
    global: {
      plugins: appPlugins({
        signedIn: true,
        access: roles ? [catalogAccess] : [],
      }),
    },
    attachTo: document.body,
  })
  await flushPromises()
  await flushPromises()
  return wrapper
}

describe('WidgetHost', () => {
  it('runs a widget whose role the person holds', async () => {
    const wrapper = await host('odh-gated', true)
    expect(loadWidget).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="access-revoked"]').exists()).toBe(false)
  })

  it('does not load the script of a widget whose role was taken away, and says so with a way to ask', async () => {
    const wrapper = await host('odh-gated', false)
    expect(loadWidget).not.toHaveBeenCalled()
    const revoked = wrapper.get('[data-testid="access-revoked"]')
    expect(revoked.text()).toContain('You no longer have access to this widget')
    expect(revoked.text()).toContain(
      'needs the role opendatahub-catalog:catalog-editor',
    )
    const request = revoked.get('a')
    expect(request.text()).toBe('Request access')
    expect(request.attributes('href')).toMatch(
      /^mailto:help@example\.org\?subject=/,
    )
  })

  it('shows a widget the catalogue no longer lists as unavailable and loads nothing', async () => {
    const wrapper = await host('odh-removed', true)
    expect(loadWidget).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('This widget is no longer available.')
  })

  it('shows a failed load in its own frame and loads again on Try again', async () => {
    loadWidget.mockRejectedValueOnce(new Error('integrity'))
    const wrapper = await host('odh-databrowser-links', true)
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'This widget could not be loaded',
    )
    await wrapper.get('[role="alert"] button').trigger('click')
    expect(loadWidget).toHaveBeenCalledTimes(2)
  })

  it('says a reload is needed when the file ran without defining its element, and offers no retry', async () => {
    loadWidget.mockRejectedValueOnce(
      new WidgetLoadError('odh-databrowser-links', false),
    )
    const wrapper = await host('odh-databrowser-links', true)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('Reload the page')
    expect(alert.text()).not.toContain('Try again')
    expect(alert.text()).toContain('cannot run it again')
  })

  it('draws a console widget without loading a script', async () => {
    const wrapper = await host('console.tokens', true)
    expect(loadWidget).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Values are shown only once')
  })
})
