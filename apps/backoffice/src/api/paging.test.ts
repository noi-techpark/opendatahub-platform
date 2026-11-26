import { describe, expect, it } from 'vitest'
import {
  lastPage,
  nextPageNumber,
  pageRange,
  readAllPages,
  slicePage,
} from './paging.ts'

describe('nextPageNumber', () => {
  it('counts on while pages are left and stops at the last', () => {
    expect(nextPageNumber({ pagenumber: 1, totalPages: 3 })).toBe(2)
    expect(nextPageNumber({ pagenumber: 3, totalPages: 3 })).toBeUndefined()
    expect(nextPageNumber({ pagenumber: 1, totalPages: 0 })).toBeUndefined()
  })
})

describe('readAllPages', () => {
  it('reads every page in order and no more', async () => {
    const asked: number[] = []
    const items = await readAllPages(async (pagenumber) => {
      asked.push(pagenumber)
      return {
        items: [pagenumber * 10, pagenumber * 10 + 1],
        pagenumber,
        totalPages: 3,
      }
    })
    expect(asked).toEqual([1, 2, 3])
    expect(items).toEqual([10, 11, 20, 21, 30, 31])
  })

  it('makes one request for an empty list', async () => {
    let asked = 0
    const items = await readAllPages(async (pagenumber) => {
      asked++
      return { items: [], pagenumber, totalPages: 0 }
    })
    expect(asked).toBe(1)
    expect(items).toEqual([])
  })
})

describe('pageRange', () => {
  it('names the first and last item of a page and stops at the total', () => {
    expect(pageRange(1, 20, 134)).toEqual({ from: 1, to: 20 })
    expect(pageRange(7, 20, 134)).toEqual({ from: 121, to: 134 })
  })

  it('has no range for a page past the end or an empty list', () => {
    expect(pageRange(8, 20, 134)).toBeUndefined()
    expect(pageRange(1, 20, 0)).toBeUndefined()
  })
})

describe('lastPage', () => {
  it('rounds up and counts an empty list as one page', () => {
    expect(lastPage(134, 20)).toBe(7)
    expect(lastPage(40, 20)).toBe(2)
    expect(lastPage(0, 20)).toBe(1)
  })
})

describe('slicePage', () => {
  it('cuts the page out of a list in memory', () => {
    const items = [1, 2, 3, 4, 5]
    expect(slicePage(items, 2, 2)).toEqual([3, 4])
    expect(slicePage(items, 3, 2)).toEqual([5])
    expect(slicePage(items, 4, 2)).toEqual([])
  })
})
