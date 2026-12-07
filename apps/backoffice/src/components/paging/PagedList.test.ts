import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import PagedList from './PagedList.vue'

function mountList(props: Record<string, unknown> = {}) {
  return mount(PagedList, {
    props: {
      name: 'Collections',
      page: 2,
      pageCount: 5,
      total: 230,
      pageSize: 50,
      sizeChoices: [20, 50, 100],
      ...props,
    },
    slots: { default: '<ul><li>row</li></ul>' },
  })
}

describe('a paged list', () => {
  it('puts a named pager above and below the list, both showing the same range', () => {
    const wrapper = mountList()
    const navs = wrapper.findAll('nav')
    expect(navs.map((nav) => nav.attributes('aria-label'))).toEqual([
      'Pagination of Collections, above the list',
      'Pagination of Collections, below the list',
    ])
    expect(navs.map((nav) => nav.find('p').text())).toEqual([
      '51–100 of 230',
      '51–100 of 230',
    ])
  })

  it('says nothing while it merely loads, and the range once the page changes', async () => {
    const wrapper = mountList()
    expect(wrapper.find('[role="status"]').text()).toBe('')
    await wrapper.setProps({ page: 3 })
    expect(wrapper.find('[role="status"]').text()).toBe(
      'Showing 101–150 of 230',
    )
  })

  it('marks the current page and asks for the page of the button pressed', async () => {
    const wrapper = mountList()
    const below = wrapper.findAll('nav')[1]!
    const current = below.find('[aria-current="page"]')
    expect(current.attributes('aria-label')).toBe('Page 2')
    await below.find('[aria-label="Next page"]').trigger('click')
    await wrapper
      .findAll('nav')[0]!
      .find('[aria-label="Page 5"]')
      .trigger('click')
    expect(wrapper.emitted('update:page')).toEqual([[3], [5]])
  })

  it('offers the page sizes above and below', () => {
    const wrapper = mountList()
    expect(wrapper.findAll('select')).toHaveLength(2)
  })

  it('passes the page size chosen on', async () => {
    const wrapper = mountList()
    await wrapper.findAll('select')[0]!.setValue('100')
    expect(wrapper.emitted('update:pageSize')).toEqual([[100]])
  })

  it('offers no page size where none is given', () => {
    const wrapper = mountList({ sizeChoices: undefined })
    expect(wrapper.find('select').exists()).toBe(false)
  })

  it('says only the page where the list has no known end', () => {
    const wrapper = mountList({ total: undefined, pageSize: 20, page: 3 })
    expect(wrapper.findAll('nav').map((nav) => nav.find('p').text())).toEqual([
      'Page 3',
      'Page 3',
    ])
  })

  it('marks the list busy while the next page loads', () => {
    expect(mountList({ busy: true }).find('[aria-busy="true"]').exists()).toBe(
      true,
    )
    expect(mountList().find('[aria-busy]').exists()).toBe(false)
  })

  it('keeps both pagers when everything fits one page', () => {
    const wrapper = mountList({ page: 1, pageCount: 1, total: 8 })
    expect(wrapper.findAll('nav')).toHaveLength(2)
    expect(wrapper.text()).toContain('row')
  })

  it('scrolls the top of the list into view after a change from the bar below, not above', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    Element.prototype.getBoundingClientRect = () => ({ top: -500 }) as DOMRect
    const wrapper = mountList()
    await wrapper
      .findAll('nav')[0]!
      .find('[aria-label="Next page"]')
      .trigger('click')
    await nextTick()
    expect(scroll).not.toHaveBeenCalled()
    await wrapper
      .findAll('nav')[1]!
      .find('[aria-label="Next page"]')
      .trigger('click')
    await nextTick()
    expect(scroll).toHaveBeenCalledWith({ block: 'start' })
  })

  it('leaves the scroll alone when the list already starts in view', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    Element.prototype.getBoundingClientRect = () => ({ top: 40 }) as DOMRect
    const wrapper = mountList()
    await wrapper
      .findAll('nav')[1]!
      .find('[aria-label="Next page"]')
      .trigger('click')
    await nextTick()
    expect(scroll).not.toHaveBeenCalled()
  })
})
