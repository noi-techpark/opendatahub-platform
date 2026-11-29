import {
  decodePayload,
  MAX_PAYLOAD_CHARS,
  PIN_VERSION,
  pinKinds,
} from '@opendatahub/pin'
import type { PinTool } from '@opendatahub/pin'
import { tableUrl } from '@opendatahub/widgets/core'
import type { Options } from '@opendatahub/widgets/core'
import { manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'
import { strings, tableFilters, tableOfUrl } from './table.ts'
import type { WidgetManifest } from './types.ts'

/** The widget each allowlisted kind becomes. */
const widgetOf: Record<PinTool, Record<string, string>> = {
  databrowser: {
    'table-view': 'console.link',
    'custom-view': 'console.link',
  },
  analytics: { chart: 'odh-timeseries-chart' },
  catalog: { map: 'odh-map-view' },
}

/** Where each tool lives; a table address in a payload must be on the Databrowser's origin. */
export interface ToolOrigins {
  databrowser?: string
  analytics?: string
  catalog: string
}

/** What is wrong with the payload of a link that was read; the page words it. */
export type PinDetail =
  | 'url-required'
  | 'url-not-address'
  | 'url-origin'
  | 'origin-unknown'
  | 'url-not-table'
  | 'not-object'
  | 'widget-unavailable'

export type PinFailure =
  | { reason: 'unsupported-version'; version: string }
  | { reason: 'missing'; parameter: string }
  | { reason: 'unknown-tool'; tool: string }
  | { reason: 'unknown-kind'; tool: string; kind: string }
  | { reason: 'too-large'; chars: number }
  | { reason: 'malformed' }
  | { reason: 'invalid-payload'; detail: PinDetail }

export interface ResolvedPin {
  tool: PinTool
  kind: string
  /** Manifest id of the widget the pin becomes. */
  widget: string
  options: Options
  /** Names of the options that had to be corrected; shown to the person before they confirm. */
  adjusted: string[]
}

export type PinResult =
  { ok: true; pin: ResolvedPin } | { ok: false; failure: PinFailure }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

type Mapped = Record<string, unknown> | PinDetail

/** The name a tool gave the view is the title of the tile; the button says what the widget says by default. */
const linkTo = (name: unknown, url: string) => ({
  title: name,
  description: '',
  label: '',
  url,
})

/** A table address from the Databrowser becomes a link that opens it again. Only the tool's own origin and table routes are accepted. */
function tableLink(
  origin: string | undefined,
  payload: Record<string, unknown>,
): Record<string, unknown> | PinDetail {
  if (!origin) return 'origin-unknown'
  if (typeof payload.url !== 'string') return 'url-required'
  let url: URL
  try {
    url = new URL(payload.url)
  } catch {
    return 'url-not-address'
  }
  if (url.origin !== new URL(origin).origin) {
    return 'url-origin'
  }
  if (!tableOfUrl(payload.url)) return 'url-not-table'
  return linkTo(payload.label, payload.url)
}

/** A table and a view of it, as the Databrowser's address of that view. */
function viewLink(
  origin: string | undefined,
  payload: Record<string, unknown>,
): Record<string, unknown> | PinDetail {
  if (!origin) return 'origin-unknown'
  if (typeof payload.dataset !== 'string') return 'url-not-table'
  const url = tableUrl(origin, {
    label: typeof payload.label === 'string' ? payload.label : '',
    dataset: payload.dataset,
    filters: tableFilters(payload.filters),
    columns: strings(payload.columns),
    sort: typeof payload.sort === 'string' ? payload.sort : '',
  })
  return url ? linkTo(payload.label, url) : 'url-not-table'
}

function optionsFor(
  tool: PinTool,
  kind: string,
  payload: Record<string, unknown>,
  origins: ToolOrigins,
): Mapped {
  if (tool === 'databrowser' && kind === 'table-view') {
    return tableLink(origins.databrowser, payload)
  }
  if (tool === 'databrowser') return viewLink(origins.databrowser, payload)
  return payload
}

const own = (record: object, key: string): boolean => Object.hasOwn(record, key)

/** The first path segment of what `normalizeOptions` reported, as the name of the option. */
const optionName = (error: string): string =>
  /^options\.([A-Za-z]+)/.exec(error)?.[1] ?? 'options'

/** Reads and validates a pin link. Never throws; a link is untrusted input. */
export function parsePin(
  search: string | URLSearchParams,
  origins: ToolOrigins,
  lookup: (id: string) => WidgetManifest | undefined = manifestById,
): PinResult {
  const params =
    typeof search === 'string' ? new URLSearchParams(search) : search
  const fail = (failure: PinFailure): PinResult => ({ ok: false, failure })
  const version = params.get('v')
  if (version !== PIN_VERSION) {
    return fail(
      version === null
        ? { reason: 'missing', parameter: 'v' }
        : { reason: 'unsupported-version', version },
    )
  }
  const tool = params.get('tool')
  const kind = params.get('kind')
  const encoded = params.get('payload')
  if (!tool) return fail({ reason: 'missing', parameter: 'tool' })
  if (!kind) return fail({ reason: 'missing', parameter: 'kind' })
  if (!encoded) return fail({ reason: 'missing', parameter: 'payload' })
  if (!own(pinKinds, tool)) return fail({ reason: 'unknown-tool', tool })
  const known = tool as PinTool
  if (!own(widgetOf[known], kind)) {
    return fail({ reason: 'unknown-kind', tool, kind })
  }
  if (encoded.length > MAX_PAYLOAD_CHARS) {
    return fail({ reason: 'too-large', chars: encoded.length })
  }
  let payload: unknown
  try {
    payload = decodePayload(encoded)
  } catch {
    return fail({ reason: 'malformed' })
  }
  if (!isObject(payload)) {
    return fail({
      reason: 'invalid-payload',
      detail: 'not-object',
    })
  }
  const manifest = lookup(widgetOf[known][kind]!)
  if (!manifest) {
    return fail({
      reason: 'invalid-payload',
      detail: 'widget-unavailable',
    })
  }
  const mapped = optionsFor(known, kind, payload, origins)
  if (typeof mapped === 'string') {
    return fail({ reason: 'invalid-payload', detail: mapped })
  }
  const { options, errors } = storedOptions(manifest, mapped)
  return {
    ok: true,
    pin: {
      tool: known,
      kind,
      widget: manifest.id,
      options,
      adjusted: [...new Set(errors.map(optionName))],
    },
  }
}
