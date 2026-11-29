// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineWidget } from '../base.ts'
import { translator } from '../language.ts'
import { strings } from './strings.ts'
import type { WidgetContext } from '../base.ts'
import type { WidgetSchema } from '../schema.ts'
import { effectiveAggregation, niceTicks, periodRange, seriesUrl, toSeries } from './data.ts'
import type { Aggregation, Measurement, Period, Series, Statistic } from './data.ts'
import schema from './schema.json'

export const tag = 'odh-timeseries-chart'

const SVG = 'http://www.w3.org/2000/svg'
const palette = [1, 2, 3, 4].map((n) => `rgb(var(--color-chart-${n}))`)

const css = `
.frame { padding: 16px; gap: 10px; }
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; }
.sub { font-size: 12px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 0; list-style: none; font-size: 12px; }
.legend li { display: inline-flex; align-items: center; gap: 6px; }
.legend i { width: 14px; height: 3px; display: inline-block; }
.plot { position: relative; flex: 1; min-height: 120px; }
.plot svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: pan-y; }
.tip { position: absolute; pointer-events: none; z-index: 1; padding: 6px 8px; font-size: 12px; background: rgb(var(--color-primary, 0 0 0)); color: rgb(var(--color-on-primary, 255 255 255)); border-radius: 4px; white-space: nowrap; transform: translate(-50%, -110%); }
.status { position: absolute; inset: 0; display: grid; place-content: center; gap: 8px; text-align: center; padding: 12px; background: rgb(var(--color-surface, 255 255 255) / .85); }
.link { align-self: flex-start; padding: 2px 0; border: 0; background: none; text-decoration: underline; font-size: 12px; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid rgb(var(--color-line, 227 228 231)); }
.tablewrap { overflow: auto; flex: 1; min-height: 0; }
`

const intlLocale = { en: 'en-GB', it: 'it-IT', de: 'de-DE' } as const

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

function el<K extends keyof HTMLElementTagNameMap>(name: K, className?: string, text?: string) {
  const node = document.createElement(name)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG, name)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  return node
}

type TimeStyle = 'date' | 'datetime' | 'time'

const timeFormats: Record<TimeStyle, Intl.DateTimeFormatOptions> = {
  date: { day: '2-digit', month: 'short', timeZone: 'UTC' },
  datetime: { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  time: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
}

/** Values grouped by day or week have no time of day; axes over more than a day and a half show dates. */
const tooltipStyle = (aggregation: Aggregation): TimeStyle => (aggregation === 'day' || aggregation === 'week' ? 'date' : 'datetime')

function mount(ctx: WidgetContext) {
  const language = ctx.lang()
  const t = translator(strings, language)
  const numbers = new Intl.NumberFormat(intlLocale[language], { maximumFractionDigits: 1 })
  const formatTime = (value: number, style: TimeStyle) => new Date(value).toLocaleString(intlLocale[language], timeFormats[style])
  const formatValue = (v: number) => numbers.format(v)
  const periodLabel = { '24h': t('period24h'), '3d': t('period3d'), '5d': t('period5d') }
  const statLabel = { mean: t('statMean'), min: t('statMin'), max: t('statMax'), sum: t('statSum') }
  const groupLabel = { none: t('groupNone'), hour: t('groupHour'), day: t('groupDay'), week: t('groupWeek') }
  const frame = el('section', 'frame')
  const head = el('div', 'head')
  const title = el('h2', 'title')
  const sub = el('span', 'sub muted')
  head.append(title, sub)
  const legend = el('ul', 'legend')
  const plot = el('div', 'plot')
  const toggle = el('button', 'link', t('showTable'))
  toggle.type = 'button'
  frame.append(head, legend, plot, toggle)
  ctx.root.append(frame)

  let series: Series[] = []
  let aggregation: Aggregation = 'hour'
  let asTable = false
  let state: 'idle' | 'loading' | 'error' | 'empty' | 'ready' = 'idle'
  let cursor = -1
  let controller: AbortController | undefined
  let signature = ''
  let width = 0

  const resize = new ResizeObserver((entries) => {
    const next = Math.round(entries[0]?.contentRect.width ?? 0)
    if (next !== width) {
      width = next
      draw()
    }
  })
  resize.observe(plot)

  toggle.addEventListener('click', () => {
    asTable = !asTable
    toggle.textContent = asTable ? t('showChart') : t('showTable')
    draw()
  })

  function overlay(text: string, retry = false) {
    const box = el('div', 'status')
    box.setAttribute('role', state === 'error' ? 'alert' : 'status')
    box.append(el('span', state === 'error' ? 'muted' : 'muted', text))
    if (retry) {
      const button = el('button', 'link', t('tryAgain'))
      button.type = 'button'
      button.addEventListener('click', () => void load(true))
      box.append(button)
    }
    plot.append(box)
  }

  const valueAt = (s: Series, time: number) => {
    const point = s.points.find((p) => p.t === time)
    return point ? formatValue(point.v) : t('noData')
  }

  function drawTable() {
    const wrap = el('div', 'tablewrap')
    const table = el('table')
    const headRow = el('tr')
    headRow.append(el('th', undefined, t('time')), ...series.map((s) => el('th', undefined, s.label)))
    const thead = el('thead')
    thead.append(headRow)
    table.append(thead)
    const body = el('tbody')
    const times = [...new Set(series.flatMap((s) => s.points.map((p) => p.t)))].sort((a, b) => a - b)
    for (const t of times) {
      const row = el('tr')
      row.append(el('td', undefined, formatTime(t, tooltipStyle(aggregation))))
      for (const s of series) row.append(el('td', undefined, valueAt(s, t)))
      body.append(row)
    }
    table.append(body)
    wrap.append(table)
    plot.append(wrap)
  }

  function drawChart() {
    const height = Math.max(plot.clientHeight, 160)
    const m = { l: 40, r: 10, t: 8, b: 22 }
    const all = series.flatMap((s) => s.points)
    const t0 = Math.min(...all.map((p) => p.t))
    const t1 = Math.max(...all.map((p) => p.t))
    const vMin = Math.min(0, ...all.map((p) => p.v))
    const vMax = Math.max(...all.map((p) => p.v))
    const ticks = niceTicks(vMin, vMax === vMin ? vMin + 1 : vMax)
    const yTop = Math.max(ticks[ticks.length - 1] ?? vMax, vMax)
    const x = (t: number) => m.l + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (width - m.l - m.r)
    const y = (v: number) => height - m.b - ((v - vMin) / (yTop - vMin || 1)) * (height - m.t - m.b)

    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'application', tabindex: 0 })
    const stationNames = series.map((s) => s.label).join(', ')
    const last = series.map((s) => `${s.label} ${formatValue(s.points[s.points.length - 1]?.v ?? 0)}`).join(', ')
    root.setAttribute('aria-label', t('chartLabel', { title: title.textContent || t('defaultTitle'), stations: stationNames, latest: last }))

    for (const tick of ticks) {
      root.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(tick), y2: y(tick), stroke: 'rgb(var(--color-line, 227 228 231))' }))
      const label = svg('text', { x: m.l - 6, y: y(tick) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'rgb(var(--color-ink-muted, 86 90 100))' })
      label.textContent = formatValue(tick)
      root.append(label)
    }
    const xTicks = width < 360 ? 3 : 5
    for (let i = 0; i < xTicks; i++) {
      const t = t0 + ((t1 - t0) * i) / (xTicks - 1)
      const label = svg('text', { x: x(t), y: height - 4, 'text-anchor': i === 0 ? 'start' : i === xTicks - 1 ? 'end' : 'middle', 'font-size': 11, fill: 'rgb(var(--color-ink-muted, 86 90 100))' })
      label.textContent = formatTime(t, t1 - t0 > 36 * 3_600_000 ? 'date' : 'time')
      root.append(label)
    }
    series.forEach((s, index) => {
      const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
      root.append(svg('path', { d, fill: 'none', stroke: palette[index % palette.length]!, 'stroke-width': 2, 'stroke-linejoin': 'round' }))
    })
    const guide = svg('line', { y1: m.t, y2: height - m.b, stroke: 'rgb(var(--color-ink-subtle, 138 141 148))', visibility: 'hidden' })
    root.append(guide)
    const tip = el('div', 'tip')
    tip.hidden = true
    const times = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b)

    function show(index: number) {
      cursor = Math.max(0, Math.min(times.length - 1, index))
      const t = times[cursor]!
      guide.setAttribute('x1', String(x(t)))
      guide.setAttribute('x2', String(x(t)))
      guide.setAttribute('visibility', 'visible')
      const lines = series.map((s) => {
        const point = s.points.find((p) => p.t === t)
        return point ? `${s.label}: ${formatValue(point.v)}` : null
      }).filter(Boolean)
      tip.textContent = `${formatTime(t, tooltipStyle(aggregation))}  ${lines.join('  ')}`
      tip.style.left = `${Math.min(Math.max(x(t), 80), width - 80)}px`
      tip.style.top = `${m.t + 28}px`
      tip.hidden = false
    }
    root.addEventListener('pointermove', (event) => {
      const rect = root.getBoundingClientRect()
      const px = ((event.clientX - rect.left) / rect.width) * width
      let best = 0
      times.forEach((t, i) => {
        if (Math.abs(x(t) - px) < Math.abs(x(times[best]!) - px)) best = i
      })
      show(best)
    })
    root.addEventListener('pointerleave', () => {
      guide.setAttribute('visibility', 'hidden')
      tip.hidden = true
    })
    root.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (!step) return
      event.preventDefault()
      show(cursor < 0 ? (step > 0 ? 0 : times.length - 1) : cursor + step)
    })
    plot.append(root, tip)
  }

  function draw() {
    plot.replaceChildren()
    legend.replaceChildren()
    toggle.hidden = state !== 'ready'
    if (state === 'loading') overlay(t('loading'))
    if (state === 'error') overlay(t('loadFailed'), true)
    if (state === 'empty') overlay(ctx.options().stations && (ctx.options().stations as string[]).length === 0 ? t('chooseStation') : t('noValues'))
    if (state !== 'ready' || width === 0) return
    series.forEach((s, index) => {
      const item = el('li')
      const swatch = el('i')
      swatch.style.background = palette[index % palette.length]!
      item.append(swatch, document.createTextNode(s.label))
      legend.append(item)
    })
    if (asTable) drawTable()
    else drawChart()
  }

  function describe(options: Record<string, unknown>) {
    const label = (options.title as string) || ''
    title.textContent = label || t('defaultTitle')
    const period = options.period as Period
    const dataType = String(options.dataType)
    const group = effectiveAggregation(period, options.aggregation as Aggregation)
    sub.textContent = `${dataType} · ${periodLabel[period]} · ${group === 'none' ? groupLabel.none : `${groupLabel[group]} ${statLabel[options.statistic as Statistic]}`}`
  }

  async function load(force = false) {
    const options = ctx.options()
    describe(options)
    const stations = options.stations as string[]
    const period = options.period as Period
    aggregation = effectiveAggregation(period, options.aggregation as Aggregation)
    const next = JSON.stringify([options.apiBase, options.stationType, options.dataType, stations, period])
    if (!force && next === signature) {
      series = series.length ? toSeries(rawRows, aggregation, options.statistic as Statistic) : series
      draw()
      return
    }
    signature = next
    controller?.abort()
    if (stations.length === 0) {
      state = 'empty'
      series = []
      draw()
      return
    }
    state = 'loading'
    draw()
    controller = new AbortController()
    const { signal } = controller
    try {
      const { from, to } = periodRange(period, new Date())
      const response = await ctx.fetcher()(seriesUrl(String(options.apiBase), String(options.stationType), String(options.dataType), stations, from, to), { signal, headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(await failureOf(response))
      const body = (await response.json()) as { data?: Measurement[] }
      rawRows = body.data ?? []
      series = toSeries(rawRows, aggregation, options.statistic as Statistic)
      state = series.some((s) => s.points.length) ? 'ready' : 'empty'
      ctx.emit('ready', { series: series.length })
    } catch (error) {
      if (signal.aborted) return
      signature = ''
      state = 'error'
      ctx.emit('error', { message: String(error) })
    }
    draw()
  }

  let rawRows: Measurement[] = []

  return {
    update() {
      void load()
    },
    destroy() {
      controller?.abort()
      resize.disconnect()
      frame.remove()
    },
  }
}

defineWidget(tag, { schema: schema as WidgetSchema, css, mount })
