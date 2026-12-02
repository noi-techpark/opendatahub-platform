/** Version of the pin link contract; a link of another version is refused, not guessed at. */
export const PIN_VERSION = '1'

/**
 * Characters of the encoded payload. The payload travels in the fragment, which no server sees, so
 * no URL limit applies; the cap only keeps a huge blob out of a dashboard. The console refuses a
 * longer one before it decodes anything.
 */
export const MAX_PAYLOAD_CHARS = 65536

export interface FilterPayload {
  field: string
  operator: string
  value: string
}

/** The window of a chart: the last 24 hours, 3 days or 5 days up to now, or two moments (ISO 8601). */
export type ChartRange =
  { preset: '24h' | '3d' | '5d' } | { from: string; to: string }

/** One measurement of one station of a distribution. */
export interface ChartSeries {
  distribution: string
  stationType: string
  station: string
  dataType: string
  /** Seconds between two values, when the tool knows it. */
  period?: number
}

/** What each tool may pin, by kind: the payload the console reads. */
export interface PinPayloads {
  databrowser: {
    /** A table address as the Databrowser shows it, on the Databrowser's own origin. */
    'table-view': { label: string; url: string }
    'custom-view': {
      label: string
      dataset: string
      filters?: FilterPayload[]
      columns?: string[]
      sort?: string
    }
    chart: {
      title?: string
      range: ChartRange
      series: ChartSeries[]
    }
  }
  analytics: {
    chart: {
      title?: string
      stationType: string
      stations: string[]
      dataType: string
      period?: string
      aggregation?: string
      statistic?: string
    }
  }
  catalog: {
    map: {
      title?: string
      lng?: number
      lat?: number
      zoom?: number
      layers: string[]
      rail?: string
      category?: string
    }
  }
}

export type PinTool = keyof PinPayloads
export type PinKind<T extends PinTool> = keyof PinPayloads[T] & string

/** The allowlist: the tools and kinds a link may name. The console maps each kind to a widget. */
export const pinKinds: { [T in PinTool]: PinKind<T>[] } = {
  databrowser: ['table-view', 'custom-view', 'chart'],
  analytics: ['chart'],
  catalog: ['map'],
}
