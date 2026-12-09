import { describe, expect, it, vi } from 'vitest'
import {
  exampleDatasetCount,
  exampleDatasets,
  exampleDays,
  exampleRateLimit,
  exampleRequestTotal,
  exampleRetirement,
  exampleSuccess,
  exampleTokens,
  exampleTrends,
} from './example-data.ts'

describe('the example data', () => {
  it('is the same on every load, and draws no randomness', async () => {
    const random = vi.spyOn(Math, 'random')
    vi.resetModules()
    const again = await import('./example-data.ts')
    expect(random).not.toHaveBeenCalled()
    expect(again.exampleTokens).toEqual(exampleTokens)
    expect(again.exampleTrends).toEqual(exampleTrends)
    expect(again.exampleDays).toEqual(exampleDays)
    random.mockRestore()
  })

  it('has a value of every token for each of the 30 days, ending on the same day', () => {
    expect(exampleDays).toHaveLength(30)
    expect(new Date(exampleDays.at(-1)!).toISOString()).toBe(
      '2026-12-08T00:00:00.000Z',
    )
    expect(exampleTokens.map((token) => token.name)).toEqual([
      'Website',
      'Nightly import',
      'Personal',
    ])
    for (const token of exampleTokens) {
      expect(token.values).toHaveLength(30)
      expect(token.values.every((value) => value >= 0)).toBe(true)
    }
  })

  it('agrees with itself: the figure is the chart’s total, today is the chart’s last day', () => {
    const thousands = (values: readonly number[]) =>
      values.reduce((sum, value) => sum + value, 0)
    const total = thousands(exampleTokens.flatMap((token) => token.values))
    expect(exampleRequestTotal).toBe(Math.round(total * 1000))
    const last = exampleTokens.reduce(
      (sum, token) => sum + token.values.at(-1)!,
      0,
    )
    expect(exampleRateLimit.used).toBe(Math.round(last * 1000))
    expect(exampleRateLimit.fraction).toBeGreaterThan(0.55)
    expect(exampleRateLimit.fraction).toBeLessThan(0.7)
    expect(exampleSuccess.errors).toBeLessThan(exampleRequestTotal / 100)
  })

  it('counts the datasets it lists, and the notice is about one of them', () => {
    expect(exampleDatasetCount.total).toBe(exampleDatasets.length)
    expect(exampleDatasetCount.retiring).toBe(1)
    const retiring = exampleDatasets.find(
      (dataset) => dataset.id === exampleRetirement.id,
    )!
    expect(retiring.status).toBe('retiring')
    expect(retiring.calls).toBe(exampleRetirement.calls)
    expect(exampleTrends.datasets.at(-1)).toBe(exampleDatasetCount.total)
  })
})
