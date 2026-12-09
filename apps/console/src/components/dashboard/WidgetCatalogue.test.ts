import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appPlugins, catalogAccess } from '../../../test/support.ts'
import type { WebcomponentManifest } from '../../dashboard/types.ts'
import WidgetCatalogue from './WidgetCatalogue.vue'

const gated: WebcomponentManifest = {
  source: 'webcomponent',
  id: 'odh-gated',
  tag: 'odh-gated',
  version: '1.0.0',
  delivery: 'packaged',
  scripts: [{ url: '/widgets/odh-gated@1.0.0.js', integrity: 'sha384-x' }],
  title: 'Gated widget',
  description: 'Only for editors.',
  category: 'charts',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 2, h: 2 },
  requiredRole: 'opendatahub-catalog:catalog-editor',
  options: { type: 'object', properties: {} },
}

vi.mock('../../dashboard/loader.ts', () => ({
  loadWidget: () => new Promise<void>(() => undefined),
}))
vi.mock('../../dashboard/manifests.ts', async (original) => {
  const real = await original<typeof import('../../dashboard/manifests.ts')>()
  return {
    ...real,
    offeredTo: (holder: Parameters<typeof real.offeredTo>[0]) =>
      real.offeredTo(holder, [...real.manifests, gated]),
  }
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ items: [], data: [] })),
  )
})

async function catalogue(roles: boolean, full = false) {
  const wrapper = mount(WidgetCatalogue, {
    props: { full },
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

const titles = (wrapper: Awaited<ReturnType<typeof catalogue>>) =>
  wrapper.findAll('h3').map((heading) => heading.text())

describe('WidgetCatalogue', () => {
  it('lists the trusted widgets by category, the example ones saying so, and nothing else', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper)).toEqual([
      'Section title',
      'Text',
      'Tokens',
      'Datasets I use',
      'Link',
      'Map with collection rail',
      'My API requests',
      'Rate limit today',
      'Successful calls',
      'Datasets in use',
      'My requests per day',
      'Time series chart',
      'Changelog',
      'New datasets',
    ])
    const examples = wrapper
      .findAll('li article')
      .filter((card) => /example data/i.test(card.text()))
      .map((card) => card.get('h3').text())
    expect(examples).toEqual([
      'Datasets I use',
      'My API requests',
      'Rate limit today',
      'Successful calls',
      'Datasets in use',
      'My requests per day',
      'New datasets',
    ])
  })

  it('offers the link as a plain Link, not as a Databrowser widget', async () => {
    const wrapper = await catalogue(false)
    expect(wrapper.text()).not.toMatch(/databrowser/i)
  })

  it('lists the layout widgets first', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper).slice(0, 2)).toEqual(['Section title', 'Text'])
  })

  it('makes the whole card the target: one button per card, named for the widget', async () => {
    const wrapper = await catalogue(false)
    const cards = wrapper.findAll('li article')
    expect(cards.length).toBeGreaterThan(5)
    for (const card of cards) {
      const buttons = card.findAll('button')
      expect(buttons).toHaveLength(1)
      expect(buttons[0]!.attributes('aria-label')).toMatch(
        /^Place .+ in the dashboard$/,
      )
      expect(buttons[0]!.element.closest('h3')).not.toBeNull()
    }
  })

  it('does not offer a widget behind a role to a person without it, and does not name it', async () => {
    const wrapper = await catalogue(false)
    expect(titles(wrapper)).not.toContain('Gated widget')
    expect(wrapper.text()).not.toContain('Only for editors.')
    expect(wrapper.text()).toContain(
      'Some widgets are only offered to people with a role.',
    )
  })

  it('offers it, tagged with the role, to a person who holds it', async () => {
    const wrapper = await catalogue(true)
    expect(titles(wrapper)).toContain('Gated widget')
    expect(wrapper.text()).toContain(
      'Needs the role opendatahub-catalog:catalog-editor',
    )
  })

  it('filters by category and by search', async () => {
    const wrapper = await catalogue(false)
    await wrapper.get('input[type="search"], input').setValue('chart')
    await flushPromises()
    expect(titles(wrapper)).toContain('Time series chart')
    expect(titles(wrapper)).not.toContain('Tokens')
    await wrapper.get('input[type="search"], input').setValue('nothing like it')
    await flushPromises()
    expect(wrapper.text()).toContain('No widget matches “nothing like it”.')
  })

  it('chooses a widget at once: the dashboard is its preview', async () => {
    const wrapper = await catalogue(false)
    await wrapper
      .get('button[aria-label="Place Time series chart in the dashboard"]')
      .trigger('click')
    const chosen = wrapper.emitted('choose') as [{ id: string }][]
    expect(chosen.map(([manifest]) => manifest.id)).toEqual([
      'odh-timeseries-chart',
    ])
  })

  it('marks no widget as trusted and gives no default size: only the exception is marked', async () => {
    const wrapper = await catalogue(false)
    expect(wrapper.text()).not.toContain('Trusted')
    expect(wrapper.text()).not.toContain('Default size')
  })

  it('refuses to add when the dashboard is full', async () => {
    const wrapper = await catalogue(false, true)
    expect(wrapper.text()).toContain('most widgets it can hold')
    await wrapper
      .get('button[aria-label="Place Tokens in the dashboard"]')
      .trigger('click')
    expect(wrapper.emitted('choose')).toBeUndefined()
  })
})
