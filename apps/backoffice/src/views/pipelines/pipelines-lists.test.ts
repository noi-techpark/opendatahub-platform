import { DOMWrapper } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { server } from '../../../test/mocks/server.ts'
import { mountApp, settle } from '../../../test/support.ts'
import type { Role } from '../../access/roles.ts'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

async function open(path: string, roles?: Role[]) {
  const mounted = await mountApp(path, roles ? { roles } : {})
  cleanup = mounted.cleanup
  await settle(10)
  return mounted
}

describe('the scripts list', () => {
  it('lists the scripts with their active revision and the flows that use them', async () => {
    const { wrapper } = await open('/catalog/pipelines/scripts')
    expect(wrapper.find('h1').text()).toBe('Scripts')
    const link = wrapper.find(
      'a[href="/catalog/pipelines/scripts/content.geometry/edit"]',
    )
    expect(link.text()).toBe('content.geometry')
    const text = wrapper.text()
    expect(text).toContain(
      'One GeoJSONSeq feature per content record position.',
    )
    expect(text).toContain('python')
    expect(text).toContain('r4')
    expect(
      wrapper.find('a[href="/catalog/pipelines/flows/content"]').exists(),
    ).toBe(true)
    expect(text).toContain('alice')
  })

  it('offers a new script to an author only', async () => {
    const author = await open('/catalog/pipelines/scripts')
    expect(
      author.wrapper.find('a[href="/catalog/pipelines/scripts/new"]').exists(),
    ).toBe(true)
    cleanup?.()
    const viewer = await open('/catalog/pipelines/scripts', ['pipeline-viewer'])
    expect(
      viewer.wrapper.find('a[href="/catalog/pipelines/scripts/new"]').exists(),
    ).toBe(false)
  })

  it('says so when no script is stored', async () => {
    server.use(http.get('*/orchestrator/scripts', () => HttpResponse.json([])))
    const { wrapper } = await open('/catalog/pipelines/scripts')
    expect(wrapper.text()).toContain('No script is stored yet.')
  })
})

describe('a script page', () => {
  it('shows the facts, the active source and the revisions', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/scripts/content.geometry',
    )
    expect(wrapper.find('h1').text()).toBe('content.geometry')
    expect(wrapper.text()).toContain('python')
    expect(wrapper.text()).toContain('Active revision 4')
    expect(wrapper.text()).toContain('Round to six decimals, by alice')
    expect(
      wrapper.find('[aria-label="Source of revision 4"]').text(),
    ).toContain('from opendatahub_flow import step')
    expect(wrapper.text()).toContain('Revisions')
    expect(
      wrapper
        .find('a[href="/catalog/pipelines/scripts/content.geometry/edit"]')
        .exists(),
    ).toBe(true)
  })

  it('shows the diff against the previous revision on request', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/scripts/content.geometry',
    )
    await wrapper
      .find('button[aria-label="Show the diff of revision 4"]')
      .trigger('click')
    await settle(8)
    const diff = wrapper.find('[aria-label="Diff of revision 4"]')
    expect(diff.text()).toContain('round(lon, 6)')
    expect(wrapper.text()).toContain('Revision 4 compared with revision 3.')
    expect(diff.findAll('[data-kind="add"]')).toHaveLength(1)
    expect(diff.findAll('[data-kind="remove"]')).toHaveLength(1)
  })

  it('tells a viewer that only authors change scripts', async () => {
    const { wrapper } = await open(
      '/catalog/pipelines/scripts/content.geometry',
      ['pipeline-viewer'],
    )
    expect(wrapper.text()).toContain('Only authors change scripts.')
    expect(
      wrapper
        .find('a[href="/catalog/pipelines/scripts/content.geometry/edit"]')
        .exists(),
    ).toBe(false)
  })
})

describe('a flow page', () => {
  it('shows the facts, the scripts it names, the active YAML and the revisions', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    expect(wrapper.find('h1').text()).toBe('content')
    const text = wrapper.text()
    expect(text).toContain('Per distribution')
    expect(text).toContain('r7')
    expect(text).toContain('r8')
    expect(text).toContain('newest')
    expect(
      wrapper
        .find('a[href="/catalog/pipelines/scripts/content.geometry"]')
        .exists(),
    ).toBe(true)
    expect(
      wrapper.find('a[href="/catalog/pipelines/bindings?flow=content"]').text(),
    ).toBe('Bindings of content')
    expect(text).toContain('Active revision 7')
    expect(wrapper.find('[aria-label="YAML of revision 7"]').exists()).toBe(
      true,
    )
    expect(
      wrapper.find('a[href="/catalog/pipelines/flows/content/edit"]').exists(),
    ).toBe(true)
  })

  it('lists every revision and shows the source of one', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content')
    expect(wrapper.text()).toContain('Revisions')
    const button = wrapper
      .findAll('button')
      .find((item) =>
        item.attributes('aria-label')?.startsWith('Show the source'),
      )
    expect(button).toBeDefined()
    await button!.trigger('click')
    await settle(8)
    expect(wrapper.find('[aria-label^="Source of revision"]').exists()).toBe(
      true,
    )
  })

  it('tells a viewer that only authors change flows', async () => {
    const { wrapper } = await open('/catalog/pipelines/flows/content', [
      'pipeline-viewer',
    ])
    expect(wrapper.text()).toContain('Only authors change flows.')
    expect(
      wrapper.find('a[href="/catalog/pipelines/flows/content/edit"]').exists(),
    ).toBe(false)
  })

  it('shows what the engine answers when the flow is unknown', async () => {
    server.use(
      http.get('*/orchestrator/flows/missing', () =>
        HttpResponse.json(
          { title: 'Not found', status: 404, detail: 'no flow missing' },
          {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { wrapper } = await open('/catalog/pipelines/flows/missing')
    expect(new DOMWrapper(document.body).text()).toContain('no flow missing')
    expect(wrapper.find('h1').text()).toBe('missing')
  })
})
