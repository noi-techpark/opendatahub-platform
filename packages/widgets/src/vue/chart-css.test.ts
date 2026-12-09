// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest'
import styles from './chart.css?inline'

describe('the chart stylesheet', () => {
  it('sizes the legend keys, which the design system draws in a component of its own', () => {
    expect(styles).toContain('.h-3')
    expect(styles).toContain('.w-\\[22px\\]')
  })
})
