import type { MessageKey } from '@opendatahub/i18n'
import type { ParamSpec } from '../../../composables/engine-types.ts'
import type { Translate } from './binding-text.ts'

function key(name: string) {
  return `backoffice.pipelines.bindings.params.${name}` as MessageKey
}

export interface ParamField {
  name: string
  type: ParamSpec['type']
  description: string
  options: unknown[]
  hasDefault: boolean
  default: unknown
}

// One row of the params form: `override` is whether this binding sets the param at all.
export interface ParamState {
  override: boolean
  text: string
}

export type ParamStates = Record<string, ParamState>

export function paramFields(
  specs: Record<string, ParamSpec> | undefined,
): ParamField[] {
  return Object.entries(specs ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, spec]) => ({
      name,
      type: spec.type,
      description: spec.description ?? '',
      options: spec.enum ?? [],
      hasDefault: 'default' in spec,
      default: spec.default,
    }))
}

export function isChoice(field: ParamField) {
  return field.options.length > 0 && field.type !== 'list'
}

export function textOf(field: ParamField, value: unknown): string {
  if (value === undefined || value === null) return ''
  if (field.type === 'list' && Array.isArray(value))
    return value.map(String).join('\n')
  if (field.type === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}

export function defaultText(field: ParamField) {
  return field.hasDefault ? textOf(field, field.default) : ''
}

// `current` holds what the binding itself sets; `shown` is what an unset param displays.
export function paramStates(
  fields: ParamField[],
  current: Record<string, unknown>,
  shown: Record<string, unknown> = {},
): ParamStates {
  return Object.fromEntries(
    fields.map((field) => {
      const override = field.name in current
      const value = override ? current[field.name] : shown[field.name]
      return [
        field.name,
        {
          override,
          text: value === undefined ? defaultText(field) : textOf(field, value),
        },
      ]
    }),
  )
}

export function undeclared(
  fields: ParamField[],
  current: Record<string, unknown>,
) {
  const known = new Set(fields.map((field) => field.name))
  return Object.keys(current).filter((name) => !known.has(name))
}

function listItemParser(field: ParamField): (item: string) => unknown {
  const sample = Array.isArray(field.default)
    ? field.default[0]
    : field.options[0]
  if (typeof sample === 'number') return Number
  return (item) => item
}

type Parsed = { value: unknown } | { error: string }

export function parseText(
  t: Translate,
  field: ParamField,
  text: string,
): Parsed {
  const trimmed = text.trim()
  switch (field.type) {
    case 'integer':
    case 'number': {
      const value = Number(trimmed)
      if (!trimmed || !Number.isFinite(value))
        return { error: t(key('errors.number')) }
      if (field.type === 'integer' && !Number.isInteger(value))
        return { error: t(key('errors.integer')) }
      return { value }
    }
    case 'boolean':
      return { value: trimmed === 'true' }
    case 'list': {
      const parse = listItemParser(field)
      const items = text
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean)
        .map(parse)
      if (items.some((item) => typeof item === 'number' && Number.isNaN(item)))
        return { error: t(key('errors.listNumbers')) }
      const allowed = field.options.map(String)
      const bad = items.find(
        (item) => allowed.length && !allowed.includes(String(item)),
      )
      if (bad !== undefined)
        return {
          error: t(key('errors.listItem'), {
            item: String(bad),
            options: allowed.join(', '),
          }),
        }
      return { value: items }
    }
    case 'object': {
      try {
        const value: unknown = JSON.parse(trimmed)
        if (value === null || typeof value !== 'object' || Array.isArray(value))
          return { error: t(key('errors.object')) }
        return { value }
      } catch {
        return { error: t(key('errors.json')) }
      }
    }
    default:
      if (field.options.length && !field.options.map(String).includes(text))
        return {
          error: t(key('errors.choice'), { options: field.options.join(', ') }),
        }
      return { value: text }
  }
}

export interface ParamsResult {
  params: Record<string, unknown>
  errors: Record<string, string>
}

export function buildParams(
  t: Translate,
  fields: ParamField[],
  states: ParamStates,
): ParamsResult {
  const params: Record<string, unknown> = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const state = states[field.name]
    if (!state?.override) continue
    const parsed = parseText(t, field, state.text)
    if ('error' in parsed) errors[field.name] = parsed.error
    else params[field.name] = parsed.value
  }
  return { params, errors }
}

// What a binding saves. While the flow's declared params are unknown, the form cannot say what to
// keep, so the binding's own params are sent back unchanged instead of being replaced by none.
export function paramsToSave(
  t: Translate,
  declared: boolean,
  fields: ParamField[],
  states: ParamStates,
  existing: Record<string, unknown>,
): ParamsResult {
  if (!declared) return { params: { ...existing }, errors: {} }
  return buildParams(t, fields, states)
}
