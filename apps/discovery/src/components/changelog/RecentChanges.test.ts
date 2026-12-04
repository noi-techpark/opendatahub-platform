import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { breakingRemoval, changelogPage } from '../../../test/changelog.ts'
import { appPlugins, fakeCatalog, ok } from '../../../test/support.ts'
import RecentChanges from './RecentChanges.vue'
import UpcomingBreaking from './UpcomingBreaking.vue'

type Query = Record<string, unknown>

function client(queries: Query[], items: object[] = [breakingRemoval]) {
  return fakeCatalog({
    '/v1/changelog': (init) => {
      queries.push((init as { params: { query: Query } }).params.query)
      return ok(changelogPage(items))
    },
  })
}

describe('the recent changes of a collection or dataset', () => {
  it('shows the last three of a collection and links to all of them', async () => {
    const queries: Query[] = []
    const { plugins } = appPlugins(client(queries))
    const wrapper = mount(RecentChanges, {
      props: { type: 'collection', id: 'parking-stations' },
      global: { plugins },
    })
    await flushPromises()
    expect(queries).toEqual([
      { subject: ['collection:parking-stations'], pagenumber: 1, pagesize: 3 },
    ])
    expect(wrapper.text()).toContain('Recent changes')
    expect(wrapper.text()).toContain('The flat endpoint drops scode')
    const more = wrapper.findAll('a').at(-1)!
    expect(more.text()).toBe('All changes for this collection')
    expect(more.attributes('href')).toBe(
      '/changelog?subject=collection:parking-stations',
    )
  })

  it('is left out when a dataset has no changes', async () => {
    const { plugins } = appPlugins(client([], []))
    const wrapper = mount(RecentChanges, {
      props: { type: 'dataset', id: 'parking-stations.a22' },
      global: { plugins },
    })
    await flushPromises()
    expect(wrapper.text()).toBe('')
  })

  it('warns of a breaking change of the collection that is still ahead', async () => {
    const queries: Query[] = []
    const { plugins } = appPlugins(client(queries))
    const wrapper = mount(UpcomingBreaking, {
      props: { collectionId: 'parking-stations' },
      global: { plugins },
    })
    await flushPromises()
    expect(queries[0]).toMatchObject({ severity: ['breaking'] })
    expect(wrapper.text()).toContain('Breaking change on')
    expect(wrapper.text()).toContain('1 Mar 2099')
  })
})
