import { kebab, normalizeOptions } from '@opendatahub/widgets/core'
import type {
  OptionSchema,
  Options,
  WidgetSchema,
} from '@opendatahub/widgets/core'
import schemaJson from './schema.json'

export const schema = schemaJson as WidgetSchema

/** The most layers on at once: every layer is a tile request per view, or a feed read every 20 s. */
export const maxLayers = 10

export const optionNames = Object.keys(schema.properties)

export const attributeOf = (name: string) => kebab(name)

export interface MapOptions {
  title: string
  lng: number
  lat: number
  zoom: number
  layers: string[]
  rail: 'open' | 'collapsed' | 'hidden'
  category: string
  detail: 'panel' | 'none'
  tools: string[]
  cluster: '' | 'merged' | 'per-layer' | 'per-layer-hide'
  marker: 'pin' | 'compact' | 'dot'
  attribution: 'auto' | 'full' | 'compact'
  area: string
  selected: string
  query: string
  urlPrefix: string
  catalogSite: string
  apiBase: string
  styleUrl: string
}

/** An attribute is text: a list is written as JSON or separated by commas, a number is read by the schema. */
function typed(name: string, value: unknown) {
  const child: OptionSchema | undefined = schema.properties[name]
  if (typeof value !== 'string' || child?.type !== 'array') return value
  if (value.trim().startsWith('[')) {
    try {
      return JSON.parse(value) as unknown
    } catch {
      return undefined
    }
  }
  return value.trim() === '' ? [] : value.split(',').map((part) => part.trim())
}

/**
 * The options of the element: the single attributes, then the `config` attribute or property over
 * them, corrected against the schema (defaults filled, numbers clamped, wrong types replaced) and
 * never thrown at.
 */
export function resolveOptions(
  single: Record<string, unknown>,
  config: unknown,
) {
  const fromAttributes = Object.fromEntries(
    Object.entries(single)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([name, value]) => [name, typed(name, value)]),
  )
  const fromConfig = parseConfig(config)
  const { options, errors } = normalizeOptions(schema, {
    ...fromAttributes,
    ...fromConfig,
  } satisfies Options)
  return { options: options as unknown as MapOptions, errors }
}

function parseConfig(config: unknown): Options {
  if (typeof config === 'string') {
    try {
      return parseConfig(JSON.parse(config))
    } catch {
      return {}
    }
  }
  return typeof config === 'object' && config !== null && !Array.isArray(config)
    ? (config as Options)
    : {}
}
