import { describe, expect, it } from 'vitest'
import { nextTick, reactive } from 'vue'
import { keepWithinList, useShownPage } from './use-paging.ts'

describe('keepWithinList', () => {
  const keep = (current: readonly unknown[]) => keepWithinList(() => current)

  it('keeps the previous page while another page of the same list loads', () => {
    const previous = { items: [1] }
    const decide = keep(['collections', 'bike', { page: 2 }])
    expect(
      decide(previous, { queryKey: ['collections', 'bike', { page: 1 }] }),
    ).toBe(previous)
  })

  it('shows nothing from the list of another filter', () => {
    const decide = keep(['collections', 'park', { page: 1 }])
    expect(
      decide(
        { items: [1] },
        { queryKey: ['collections', 'bike', { page: 1 }] },
      ),
    ).toBeUndefined()
  })

  it('has nothing to keep before the first answer', () => {
    expect(
      keep(['collections', { page: 1 }])(undefined, undefined),
    ).toBeUndefined()
  })
})

describe('useShownPage', () => {
  function shown(page: number, last: number | undefined) {
    const state = reactive({ page, last })
    const shownPage = useShownPage({
      page: () => state.page,
      last: () => state.last,
    })
    return { state, shownPage }
  }

  it('shows the last page for a page past it', () => {
    expect(shown(9, 4).shownPage.value).toBe(4)
  })

  it('shows the page asked for while it exists or the answer is not in', () => {
    expect(shown(4, 4).shownPage.value).toBe(4)
    expect(shown(9, undefined).shownPage.value).toBe(9)
  })

  it('acts when the answer arrives and keeps the last page while the next answer loads', async () => {
    const { state, shownPage } = shown(9, undefined)
    state.last = 2
    await nextTick()
    expect(shownPage.value).toBe(2)
    state.last = undefined
    await nextTick()
    expect(shownPage.value).toBe(2)
  })

  it('follows the page a person turns to, whatever the last page was', async () => {
    const { state, shownPage } = shown(9, 2)
    state.last = undefined
    state.page = 1
    await nextTick()
    expect(shownPage.value).toBe(1)
    state.page = 5
    await nextTick()
    expect(shownPage.value).toBe(5)
  })

  it('forgets the last page of another list that is asked for the same page', async () => {
    const state = reactive({
      page: 3,
      last: 2 as number | undefined,
      list: 'a',
    })
    const shownPage = useShownPage({
      page: () => state.page,
      last: () => state.last,
      identity: () => state.list,
    })
    expect(shownPage.value).toBe(2)
    state.list = 'b'
    state.last = undefined
    await nextTick()
    expect(shownPage.value).toBe(3)
  })

  it('remembers a last page that is gone again before the next flush', () => {
    const state = reactive({ page: 9, last: undefined as number | undefined })
    const shownPage = useShownPage({
      page: () => state.page,
      last: () => state.last,
    })
    state.last = 3
    state.last = undefined
    expect(shownPage.value).toBe(3)
  })
})
