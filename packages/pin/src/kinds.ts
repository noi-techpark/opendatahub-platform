/** Version of the pin link contract; a link of another version is refused, not guessed at. */
export const PIN_VERSION = '1'

/**
 * Characters of the encoded payload. A pin is a link, and links that carry more break in mail
 * clients and chat. The console refuses a longer one before it decodes anything.
 */
export const MAX_PAYLOAD_CHARS = 2048

export interface FilterPayload {
  field: string
  operator: string
  value: string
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
  databrowser: ['table-view', 'custom-view'],
  analytics: ['chart'],
  catalog: ['map'],
}
