import { defineUrlSchema, text } from 'opendatahub-vue-design/url-state'
import { mapUrlFields } from '@opendatahub/catalog-ui'

/**
 * URL schema of `/`, the dashboard: each map widget keeps its layers, view, selected place and the
 * text of its rail's search in the address, under the prefix of its own id so two maps do not meet.
 * The rest of the page is not in the address: the edit mode, its drawers and dialogs ask something
 * of the person, and a draft of the layout is private.
 */
/** The longest rail search the address holds; the rail's input stops there, so a value never fails to read back. */
export const queryMaxLength = 80

export const mapWidgetUrl = (widgetId: string) =>
  defineUrlSchema(
    { ...mapUrlFields, q: text({ maxLength: queryMaxLength }) },
    { prefix: `${widgetId}.` },
  )
