import { describe, expect, it } from 'vitest'
import { nextPageNumber, readAllPages } from './paging.ts'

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
