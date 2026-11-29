import type { OptionSchema } from '@opendatahub/widgets/core'
import { useMessages } from '@opendatahub/i18n/vue'
import type { MessageKey } from '@opendatahub/i18n'

/**
 * The text of an option in the person's language. The schemas carry English; the console
 * translates the names and enum values it knows and falls back to the schema for a new widget.
 */
export function useOptionText() {
  const { t, has } = useMessages()
  const text = (key: string): string | undefined =>
    has(key) ? t(key as MessageKey) : undefined

  return {
    label: (name: string, schema: OptionSchema): string =>
      text(`dashboard.options.fields.${name}.label`) ?? schema.title ?? name,
    hint: (name: string, schema: OptionSchema): string | undefined =>
      text(`dashboard.options.fields.${name}.hint`) ?? schema.description,
    /** The label of one value of an enumeration; the empty value is `none`. */
    value: (name: string, schema: OptionSchema, value: string): string => {
      const index = schema.enum?.indexOf(value) ?? -1
      return (
        text(
          `dashboard.options.values.${name}.${value === '' ? 'none' : value}`,
        ) ??
        schema['x-enum-labels']?.[index] ??
        value
      )
    },
    /** What one entry of a list is called, in the singular. */
    item: (name: string, schema: OptionSchema): string =>
      text(`dashboard.options.items.${name}`) ??
      (schema.title ?? name).replace(/s$/i, '').toLowerCase(),
  }
}
