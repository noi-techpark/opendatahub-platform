import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { appPlugins, tool } from '../../test/support.ts'
import { useAccountNav } from './use-account-nav.ts'

async function nav(path: string, tools: (typeof tool)[] = [tool]) {
  const Page = defineComponent({ template: '<p />' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Page, meta: { section: 'overview' } },
      {
        path: '/credentials',
        component: Page,
        meta: { section: 'credentials' },
      },
      {
        path: '/credentials/new',
        component: Page,
        meta: { section: 'credentials' },
      },
      { path: '/:path(.*)*', component: Page },
    ],
  })
  await router.push(path)
  let result!: ReturnType<typeof useAccountNav>
  const Probe = defineComponent({
    setup() {
      result = useAccountNav()
      return () => null
    },
  })
  mount(Probe, {
    global: { plugins: [...appPlugins({ signedIn: true, tools }), router] },
  })
  return result
}

describe('useAccountNav', () => {
  it('lists the overview, the tools, then the administration in the order of the mockup', async () => {
    const { groups } = await nav('/')
    expect(groups.value.map((group) => group.id)).toEqual([
      'main',
      'tools',
      'admin',
    ])
    expect(groups.value[2]!.items.map((item) => item.label)).toEqual([
      'Profile',
      'Credentials & tokens',
    ])
  })

  it('offers nothing that does not exist yet, so no item is marked later', async () => {
    const { groups } = await nav('/')
    const items = groups.value.flatMap((group) => group.items)
    expect(items.some((item) => item.later)).toBe(false)
    expect(items.map((item) => item.label)).not.toContain('Bookmarks')
  })

  it('shows the tools of IAM as external links with a two-letter badge', async () => {
    const { groups } = await nav('/')
    expect(groups.value[1]).toMatchObject({
      label: 'My tools',
      items: [
        {
          label: tool.label,
          href: tool.url,
          external: true,
          badge: 'CB',
        },
      ],
    })
  })

  it('leaves the tools group out when the person has none', async () => {
    const { groups } = await nav('/', [])
    expect(groups.value.map((group) => group.id)).toEqual(['main', 'admin'])
  })

  it('marks no item on a page that is no section, such as the not-found page', async () => {
    const { groups, currentLabel } = await nav('/nowhere')
    expect(
      groups.value.flatMap((group) => group.items).some((item) => item.current),
    ).toBe(false)
    expect(currentLabel.value).toBe('Account')
  })

  it('marks the section of the route as current, also on a page below it', async () => {
    const { groups, currentLabel } = await nav('/credentials/new')
    const current = groups.value
      .flatMap((group) => group.items)
      .filter((item) => item.current)
    expect(current.map((item) => item.id)).toEqual(['credentials'])
    expect(currentLabel.value).toBe('Credentials & tokens')
  })
})
