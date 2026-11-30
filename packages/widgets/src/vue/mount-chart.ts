// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createApp } from 'vue'
import type { WidgetContext, WidgetInstance } from '../base.ts'
import { adoptTokens } from '../tokens.ts'
import { createChartModel } from './chart-model.ts'
import { ChartView } from './chart-view.ts'

/** Draws the chart with the design system's `SeriesChart`, a Vue app inside the element's shadow root. */
export function mountChart(ctx: WidgetContext): WidgetInstance {
  const model = createChartModel(ctx)
  const container = document.createElement('div')
  container.style.height = '100%'
  ctx.root.append(container)
  const app = createApp(ChartView, { model, language: ctx.lang() })
  app.mount(container)
  adoptTokens(ctx.host)

  return {
    update() {
      void model.load()
    },
    destroy() {
      model.stop()
      app.unmount()
      container.remove()
    },
  }
}
