import { filterExpression, tableUrl } from '@odh/widgets/core'
import type { TableButton } from '@odh/widgets/core'
import type { ResolvedPin } from './pin.ts'

export interface Fact {
  label: string
  value: string
  mono?: boolean
}

export interface SummaryContext {
  /** Message lookup by name below `dashboard.pin.facts`. */
  fact: (name: string, values?: Record<string, string | number>) => string
  databrowserOrigin: string | undefined
  /** The label of one value of an enumerated option, as the options form shows it. */
  optionValue: (name: string, value: string) => string
  /** Station names by code and dataset titles by id, where they are known; the code or id stands in otherwise. */
  stationNames: ReadonlyMap<string, string>
  datasetTitles: ReadonlyMap<string, string>
}

const list = (values: unknown, none: string) =>
  Array.isArray(values) && values.length > 0 ? values.join(', ') : none

/** The plain-language facts a person checks before pinning. */
export function pinFacts(pin: ResolvedPin, ctx: SummaryContext): Fact[] {
  const options = pin.options
  const none = ctx.fact('none')
  if (pin.widget === 'odh-databrowser-links') {
    const button = (options.buttons as TableButton[] | undefined)?.[0]
    if (!button) return []
    const filters = (button.filters ?? [])
      .map(filterExpression)
      .filter((expression) => expression !== null)
    return [
      { label: ctx.fact('opens'), value: button.dataset },
      {
        label: ctx.fact('filter'),
        value: filters.length
          ? filters.join(' and ')
          : button.rawFilter || none,
      },
      { label: ctx.fact('columns'), value: list(button.columns, none) },
      {
        label: ctx.fact('sortedBy'),
        value: button.sort || ctx.fact('defaultOrder'),
      },
      {
        label: ctx.fact('address'),
        value:
          (ctx.databrowserOrigin && tableUrl(ctx.databrowserOrigin, button)) ||
          '',
        mono: true,
      },
    ]
  }
  if (pin.widget === 'odh-timeseries-chart') {
    const codes = (options.stations as string[] | undefined) ?? []
    const grouped =
      options.aggregation === 'none'
        ? ctx.fact('notGrouped')
        : `${ctx.optionValue('aggregation', String(options.aggregation))}, ${ctx.optionValue('statistic', String(options.statistic)).toLowerCase()}`
    return [
      {
        label: ctx.fact('stations'),
        value: list(
          codes.map((code) => ctx.stationNames.get(code) ?? code),
          none,
        ),
      },
      {
        label: ctx.fact('measurement'),
        value: ctx.optionValue('dataType', String(options.dataType)),
      },
      {
        label: ctx.fact('period'),
        value: ctx.optionValue('period', String(options.period)),
      },
      { label: ctx.fact('groupedBy'), value: grouped },
    ]
  }
  if (pin.widget === 'odh-map-view') {
    const ids = (options.layers as string[] | undefined) ?? []
    return [
      {
        label: ctx.fact('datasets'),
        value: list(
          ids.map((id) => ctx.datasetTitles.get(id) ?? id),
          none,
        ),
      },
      {
        label: ctx.fact('centre'),
        value: `${String(options.lat)}, ${String(options.lng)}, ${ctx.fact('zoom', { zoom: String(options.zoom) })}`,
      },
    ]
  }
  return []
}
