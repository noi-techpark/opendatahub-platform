// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineWidget } from '../base.ts'
import type { WidgetSchema } from '../schema.ts'
import schema from '../timeseries-chart/schema.json'
import styles from './chart.css?inline'
import { mountChart } from './mount-chart.ts'

export const tag = 'odh-timeseries-chart'

defineWidget(tag, {
  schema: schema as WidgetSchema,
  css: styles,
  mount: mountChart,
})
