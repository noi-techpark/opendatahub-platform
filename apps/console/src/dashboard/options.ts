import type {
  OptionSchema,
  Options,
  WidgetSchema,
} from '@opendatahub/widgets/core'
import { normalizeOptions } from '@opendatahub/widgets/core'
import type { NormalisedOptions, WidgetManifest } from './types.ts'

/** The options schema of a widget that has nothing to configure. */
export const noOptions: WidgetSchema = { type: 'object', properties: {} }

/** Removes the options only an embedder may set, at every depth; a link or a document must never reach an address or a style URL. */
export function withoutHidden(schema: OptionSchema, value: unknown): unknown {
  if (
    schema.type === 'object' &&
    value &&
    typeof value === 'object' &&
    !Array.isArray(value)
  ) {
    const source = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (child['x-hidden'] || !(key in source)) continue
      out[key] = withoutHidden(child, source[key])
    }
    return out
  }
  if (schema.type === 'array' && Array.isArray(value) && schema.items) {
    return value.map((entry) => withoutHidden(schema.items!, entry))
  }
  return value
}

/**
 * The options a person can set, corrected against the widget's schema, or the one the form edits
 * them with: what is stored and what a pin carries. A manifest may bring its own normaliser.
 */
export function storedOptions(
  manifest: WidgetManifest,
  input: unknown,
  schema?: WidgetSchema,
): NormalisedOptions {
  if (manifest.normaliseOptions) {
    return manifest.normaliseOptions(input, schema)
  }
  return checkedOptions(schema ?? manifest.options, input)
}

function checkedOptions(schema: WidgetSchema, input: unknown) {
  const visible = withoutHidden(schema, input)
  const { options, errors } = normalizeOptions(schema, visible)
  return {
    options: withoutHidden(schema, options) as Options,
    errors,
  }
}

/** The two parts of the add panel's options: what the widget cannot do without, and the rest. */
export type FormPart = 'basic' | 'advanced'

const isSet = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== ''

/**
 * What the person can edit: not what only an embedder or a pin sets, and not what a pinned option
 * has taken the place of. `part` keeps the options the schema marks `x-advanced`, or the others;
 * `exclude` names options a pin's view owns.
 */
export function editableFields(
  schema: WidgetSchema,
  options: Options,
  { part, exclude = [] }: { part?: FormPart; exclude?: readonly string[] } = {},
): [string, OptionSchema][] {
  return Object.entries(schema.properties).filter(([key, child]) => {
    if (child['x-hidden'] || child['x-pinned'] || exclude.includes(key)) {
      return false
    }
    const replacedBy = child['x-replaced-by']
    if (replacedBy && isSet(options[replacedBy])) return false
    if (part === undefined) return true
    return (child['x-advanced'] === true) === (part === 'advanced')
  })
}
