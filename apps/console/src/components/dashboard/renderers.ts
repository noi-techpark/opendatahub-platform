import type { Component } from 'vue'
import type { WidgetRenderer } from '../../dashboard/types.ts'
import StoreWidgetHost from './StoreWidgetHost.vue'

/** The component each renderer a manifest names draws it with; it takes the placed widget as `widget`. */
export const widgetRenderers: Record<WidgetRenderer, Component> = {
  'store-frame': StoreWidgetHost,
}
