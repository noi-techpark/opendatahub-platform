import { describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import {
  keepWithinList,
  useCursorPages,
  useLastPageGuard,
} from './use-paging.ts'

describe('keepWithinList', () => {
  const keep = (current: readonly unknown[]) => keepWithinList(() => current)

  it('keeps the previous page while another page of the same list loads', () => {
    const previous = { items: [1] }
    const decide = keep(['datasets', 'bike', { page: 2 }])
    expect(
      decide(previous, { queryKey: ['datasets', 'bike', { page: 1 }] }),
    ).toBe(previous)
  })

  it('shows nothing from the list of another filter', () => {
    const decide = keep(['datasets', 'park', { page: 1 }])
    expect(
      decide({ items: [1] }, { queryKey: ['datasets', 'bike', { page: 1 }] }),
    ).toBeUndefined()
  })

  it('has nothing to keep before the first answer', () => {
    expect(
      keep(['datasets', { page: 1 }])(undefined, undefined),
    ).toBeUndefined()
  })
})

describe('useLastPageGuard', () => {
  function guarded(page: number, last: number | undefined) {
    const state = reactive({ page, last })
    const goTo = vi.fn()
    useLastPageGuard({ page: () => state.page, last: () => state.last, goTo })
    return { state, goTo }
  }

  it('takes a page past the last one to the last page', () => {
    expect(guarded(9, 4).goTo).toHaveBeenCalledWith(4)
  })

  it('leaves a page that exists and waits for the answer', () => {
    expect(guarded(4, 4).goTo).not.toHaveBeenCalled()
    expect(guarded(9, undefined).goTo).not.toHaveBeenCalled()
  })

  it('acts when the answer arrives', async () => {
    const { state, goTo } = guarded(9, undefined)
    state.last = 2
    await nextTick()
    expect(goTo).toHaveBeenCalledWith(2)
  })
})

describe('useCursorPages', () => {
  const chain: Record<string, string | undefined> = {
    '': 'c2',
    c2: 'c3',
    c3: 'c4',
    c4: undefined,
  }

  function paged(start: { page: number; cursor: string }) {
    const state = reactive({
      ...start,
      next: chain[start.cursor],
      filter: 'all',
    })
    const readNext = vi.fn(async (cursor: string) => chain[cursor])
    const go = vi.fn((page: number, cursor: string) => {
      state.page = page
      state.cursor = cursor
      state.next = chain[cursor]
    })
    const pages = useCursorPages({
      page: () => state.page,
      cursor: () => state.cursor,
      next: () => state.next,
      identity: () => state.filter,
      readNext,
      go,
    })
    return { state, pages, readNext, go }
  }

  it('counts the pages walked and a page ahead', async () => {
    const { pages } = paged({ page: 1, cursor: '' })
    expect(pages.pageCount.value).toBe(2)
    await pages.select(2)
    await nextTick()
    expect(pages.pageCount.value).toBe(3)
  })

  it('goes back to a page walked past without asking the API', async () => {
    const { pages, go, readNext } = paged({ page: 1, cursor: '' })
    await pages.select(2)
    await nextTick()
    await pages.select(3)
    await nextTick()
    await pages.select(2)
    expect(go).toHaveBeenLastCalledWith(2, 'c2')
    await pages.select(1)
    expect(go).toHaveBeenLastCalledWith(1, '')
    expect(readNext).not.toHaveBeenCalled()
  })

  it('finds the pages before the one a link opens by reading on from the first', async () => {
    const { pages, go, readNext } = paged({ page: 4, cursor: 'c4' })
    await pages.select(3)
    expect(readNext.mock.calls.map(([cursor]) => cursor)).toEqual(['', 'c2'])
    expect(go).toHaveBeenCalledWith(3, 'c3')
  })

  it('goes to the last page it reached when the walk runs out of pages, and offers no more', async () => {
    const { pages, go } = paged({ page: 6, cursor: 'c6' })
    await pages.select(5)
    expect(go).toHaveBeenCalledWith(4, 'c4')
    await nextTick()
    expect(pages.pageCount.value).toBe(4)
  })

  it('lets only the latest choice move the person', async () => {
    const { pages, go, readNext } = paged({ page: 4, cursor: 'c4' })
    let finish!: (cursor: string | undefined) => void
    readNext.mockImplementationOnce(
      () => new Promise<string | undefined>((resolve) => (finish = resolve)),
    )
    const slow = pages.select(3)
    await pages.select(1)
    expect(go).toHaveBeenCalledTimes(1)
    expect(pages.walking.value).toBe(false)
    finish('c2')
    await slow
    expect(go).toHaveBeenCalledTimes(1)
    expect(go).toHaveBeenCalledWith(1, '')
  })

  it('drops the error of a walk when the filter changes', async () => {
    const { state, pages, readNext } = paged({ page: 4, cursor: 'c4' })
    readNext.mockRejectedValueOnce(new Error('the engine is down'))
    await pages.select(3)
    expect(pages.walkError.value).not.toBeNull()
    state.filter = 'failed'
    await nextTick()
    expect(pages.walkError.value).toBeNull()
  })

  it('forgets the cursors when the filter changes', async () => {
    const { state, pages } = paged({ page: 1, cursor: '' })
    await pages.select(2)
    await nextTick()
    expect(pages.pageCount.value).toBe(3)
    state.filter = 'failed'
    state.page = 1
    state.cursor = ''
    state.next = undefined
    await nextTick()
    expect(pages.pageCount.value).toBe(1)
  })

  it('learns the next page again for a filter whose first page ends on the same cursor', async () => {
    const { state, pages } = paged({ page: 1, cursor: '' })
    expect(pages.pageCount.value).toBe(2)
    state.filter = 'last-week'
    await nextTick()
    expect(pages.pageCount.value).toBe(2)
    state.filter = 'all'
    await nextTick()
    expect(pages.pageCount.value).toBe(2)
  })

  it('drops a walk the filter outlived', async () => {
    const { state, pages, readNext, go } = paged({ page: 4, cursor: 'c4' })
    let finish!: (cursor: string | undefined) => void
    readNext.mockImplementationOnce(
      () => new Promise<string | undefined>((resolve) => (finish = resolve)),
    )
    const walk = pages.select(3)
    state.filter = 'failed'
    state.page = 1
    state.cursor = ''
    state.next = undefined
    await nextTick()
    finish('c2')
    await walk
    expect(go).not.toHaveBeenCalled()
    expect(pages.pageCount.value).toBe(1)
    expect(pages.walking.value).toBe(false)
  })

  it('reports a failed read and stays on the page', async () => {
    const { pages, readNext, go } = paged({ page: 4, cursor: 'c4' })
    readNext.mockRejectedValueOnce(new Error('the engine is down'))
    await pages.select(3)
    expect(pages.walkError.value?.message).toBe('the engine is down')
    expect(go).not.toHaveBeenCalled()
    await pages.select(3)
    expect(pages.walkError.value).toBeNull()
    expect(go).toHaveBeenCalledWith(3, 'c3')
  })
})
