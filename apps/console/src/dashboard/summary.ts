import type { ResolvedPin } from './pin.ts'
import { tableOfUrl } from './table.ts'

export interface Fact {
  label: string
  value: string
  mono?: boolean
}

export interface SummaryContext {
  /** Message lookup by name below `dashboard.pin.facts`. */
  fact: (name: string, values?: Record<string, string | number>) => string
  /** The label of one value of an enumerated option, as the options form shows it. */
  optionValue: (name: string, value: string) => string
  /** A moment as the person reads it. */
  dateTime: (value: string) => string
  /** Station names by `<station type>/<code>` and collection titles by id, where they are known; the code or id stands in otherwise. */
  stationNames: ReadonlyMap<string, string>
  collectionTitles: ReadonlyMap<string, string>
}

const list = (values: unknown, none: string) =>
  Array.isArray(values) && values.length > 0 ? values.join(', ') : none

/** The plain-language facts a person checks before pinning. */
export function pinFacts(pin: ResolvedPin, ctx: SummaryContext): Fact[] {
  const options = pin.options
  const none = ctx.fact('none')
  if (pin.widget === 'console.link') {
    const address = String(options.url ?? '')
    const table = tableOfUrl(address)
    return [
      ...(table
        ? [
            { label: ctx.fact('opens'), value: table.dataset },
            { label: ctx.fact('filter'), value: table.rawFilter || none },
            { label: ctx.fact('columns'), value: list(table.columns, none) },
            {
              label: ctx.fact('sortedBy'),
              value: table.sort || ctx.fact('defaultOrder'),
            },
          ]
        : []),
      { label: ctx.fact('address'), value: address, mono: true },
    ]
  }
  if (pin.widget === 'odh-timeseries-chart') {
    const pinned = (
      Array.isArray(options.series) ? options.series : []
    ) as Array<{ stationType: string; station: string; dataType: string }>
    const stations =
      pinned.length > 0
        ? pinned.map(({ stationType, station }) => ({ stationType, station }))
        : ((options.stations as string[] | undefined) ?? []).map((station) => ({
            stationType: String(options.stationType),
            station,
          }))
    const dataTypes =
      pinned.length > 0
        ? [...new Set(pinned.map((entry) => entry.dataType))]
        : [String(options.dataType)]
    const window =
      options.from && options.to
        ? `${ctx.dateTime(String(options.from))} – ${ctx.dateTime(String(options.to))}`
        : ctx.optionValue('period', String(options.period))
    const grouped =
      options.aggregation === 'none'
        ? ctx.fact('notGrouped')
        : `${ctx.optionValue('aggregation', String(options.aggregation))}, ${ctx.optionValue('statistic', String(options.statistic)).toLowerCase()}`
    return [
      {
        label: ctx.fact('stations'),
        value: list(
          stations.map(
            ({ stationType, station }) =>
              ctx.stationNames.get(`${stationType}/${station}`) ?? station,
          ),
          none,
        ),
      },
      {
        label: ctx.fact('measurement'),
        value: dataTypes
          .map((dataType) => ctx.optionValue('dataType', dataType))
          .join(', '),
      },
      { label: ctx.fact('period'), value: window },
      { label: ctx.fact('groupedBy'), value: grouped },
    ]
  }
  if (pin.widget === 'odh-map-view') {
    const ids = (options.layers as string[] | undefined) ?? []
    return [
      {
        label: ctx.fact('collections'),
        value: list(
          ids.map((id) => ctx.collectionTitles.get(id) ?? id),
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
