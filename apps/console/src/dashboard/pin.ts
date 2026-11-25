import {
  decodePayload,
  MAX_PAYLOAD_CHARS,
  PIN_VERSION,
  pinKinds,
} from '@opendatahub/pin'
import type { PinTool } from '@opendatahub/pin'
import type { Options } from '@odh/widgets/core'
import { manifestById } from './manifests.ts'
import { storedOptions } from './options.ts'
import type { WidgetManifest } from './types.ts'

/** The widget each allowlisted kind becomes. */
const widgetOf: Record<PinTool, Record<string, string>> = {
  databrowser: {
    'table-view': 'odh-databrowser-links',
    'custom-view': 'odh-databrowser-links',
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
  title: string
  options: Options
  /** Names of the options that had to be corrected; shown to the person before they confirm. */
  adjusted: string[]
}

export type PinResult =
  { ok: true; pin: ResolvedPin } | { ok: false; failure: PinFailure }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

type Mapped = { options: unknown; title: unknown } | PinDetail

/** A Databrowser table address becomes the button that opens it again. Only the tool's own origin and table routes are accepted. */
function tableButton(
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
  const table = /^\/dataset\/table\/(.+)$/.exec(url.pathname)
  const catalog = /^\/catalog\/distributions\/([^/]+)$/.exec(url.pathname)
  const raw = table?.[1] ?? catalog?.[1]
  if (!raw) return 'url-not-table'
  let dataset: string
  try {
    dataset = decodeURIComponent(raw)
  } catch {
    return 'url-not-table'
  }
  const fields = url.searchParams.get('fields')
  return {
    label: payload.label,
    dataset,
    rawFilter: url.searchParams.get('rawfilter') ?? '',
    columns: fields ? fields.split(',') : [],
    sort: url.searchParams.get('rawsort') ?? '',
  }
}

function optionsFor(
  tool: PinTool,
  kind: string,
  payload: Record<string, unknown>,
  origins: ToolOrigins,
): Mapped {
  if (tool === 'databrowser' && kind === 'table-view') {
    const button = tableButton(origins.databrowser, payload)
    if (typeof button === 'string') return button
    return { title: payload.label, options: { title: '', buttons: [button] } }
  }
  if (tool === 'databrowser') {
    const button = {
      label: payload.label,
      dataset: payload.dataset,
      filters: payload.filters,
      columns: payload.columns,
      sort: payload.sort,
    }
    return { title: payload.label, options: { title: '', buttons: [button] } }
  }
  return { title: payload.title, options: payload }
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
  const { options, errors } = storedOptions(manifest, mapped.options)
  const title =
    typeof mapped.title === 'string' && mapped.title.trim()
      ? mapped.title.trim().slice(0, 80)
      : ''
  return {
    ok: true,
    pin: {
      tool: known,
      kind,
      widget: manifest.id,
      title,
      options,
      adjusted: [...new Set(errors.map(optionName))],
    },
  }
}
