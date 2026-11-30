// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { shallowRef } from 'vue'
import type { ShallowRef } from 'vue'
import type { WidgetContext } from '../base.ts'
import {
  aggregationFor,
  groupsOf,
  rangeOf,
  selectionsOf,
  seriesUrl,
  toLines,
} from '../timeseries-chart/data.ts'
import type {
  Aggregation,
  Line,
  Measurement,
  Period,
  Statistic,
} from '../timeseries-chart/data.ts'

/** What the chart shows now: its data, and how it got there. */
export interface ChartState {
  status: 'empty' | 'loading' | 'error' | 'ready'
  lines: Line[]
  /** The window of the values, in milliseconds. */
  range: { from: number; to: number }
  /** True when the window is the absolute one a pin gave, not the last `period`. */
  absolute: boolean
  period: Period
  aggregation: Aggregation
  statistic: Statistic
  /** The distinct measurements drawn, for the line under the title. */
  dataTypes: string[]
  title: string
}

export interface ChartModel {
  state: ShallowRef<ChartState>
  /** Reads the options again and asks the API only when what it is asked for changed, or when `force`. */
  load: (force?: boolean) => Promise<void>
  stop: () => void
}

/** The API explains a refusal as JSON with a `message`, or as an HTML page; either way the widget only shows its own error. */
async function failureOf(response: Response): Promise<string> {
  const text = await response.text().catch(() => '')
  try {
    const message = (JSON.parse(text) as { message?: unknown }).message
    if (typeof message === 'string') return `${response.status} ${message}`
  } catch {
    // not JSON
  }
  return String(response.status)
}

export function createChartModel(ctx: WidgetContext): ChartModel {
  const state = shallowRef<ChartState>({
    status: 'empty',
    lines: [],
    range: { from: 0, to: 0 },
    absolute: false,
    period: '3d',
    aggregation: 'hour',
    statistic: 'mean',
    dataTypes: [],
    title: '',
  })
  let controller: AbortController | undefined
  let signature = ''
  let answers = new Map<string, Measurement[]>()

  function describe() {
    const options = ctx.options()
    const selections = selectionsOf(options)
    const range = rangeOf(options, new Date())
    return {
      options,
      selections,
      range,
      shown: {
        range: { from: range.from.getTime(), to: range.to.getTime() },
        absolute: range.absolute,
        period: options.period as Period,
        aggregation: aggregationFor(range, options.aggregation as Aggregation),
        statistic: options.statistic as Statistic,
        dataTypes: [
          ...new Set(selections.map((selection) => selection.dataType)),
        ],
        title: String(options.title ?? ''),
      },
    }
  }

  function lines(
    selections: ReturnType<typeof describe>['selections'],
    aggregation: Aggregation,
    statistic: Statistic,
  ) {
    return groupsOf(selections).flatMap((group) =>
      toLines(
        answers.get(`${group.stationType}/${group.dataType}`) ?? [],
        group,
        selections,
        aggregation,
        statistic,
      ),
    )
  }

  async function ask(url: string, signal: AbortSignal) {
    const response = await ctx.fetcher()(url, {
      signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(await failureOf(response))
    return ((await response.json()) as { data?: Measurement[] }).data ?? []
  }

  async function load(force = false) {
    const { options, selections, range, shown } = describe()
    const next = JSON.stringify([
      options.apiBase,
      groupsOf(selections),
      options.from,
      options.to,
      options.period,
    ])
    if (!force && next === signature) {
      const { status, range: window } = state.value
      const drawn =
        status === 'ready'
          ? lines(selections, shown.aggregation, shown.statistic)
          : state.value.lines
      state.value = { ...shown, range: window, status, lines: drawn }
      return
    }
    signature = next
    controller?.abort()
    answers = new Map()
    if (selections.length === 0) {
      state.value = { ...shown, status: 'empty', lines: [] }
      return
    }
    state.value = { ...shown, status: 'loading', lines: [] }
    controller = new AbortController()
    const { signal } = controller
    try {
      const groups = groupsOf(selections)
      const rows = await Promise.all(
        groups.map((group) =>
          ask(
            seriesUrl(
              String(options.apiBase),
              group.stationType,
              group.dataType,
              group.stations,
              range.from,
              range.to,
            ),
            signal,
          ),
        ),
      )
      groups.forEach((group, index) =>
        answers.set(`${group.stationType}/${group.dataType}`, rows[index]!),
      )
      const drawn = lines(selections, shown.aggregation, shown.statistic)
      state.value = { ...shown, status: 'ready', lines: drawn }
      ctx.emit('ready', { series: drawn.length })
    } catch (error) {
      if (signal.aborted) return
      signature = ''
      state.value = { ...shown, status: 'error', lines: [] }
      ctx.emit('error', { message: String(error) })
    }
  }

  return { state, load, stop: () => controller?.abort() }
}
