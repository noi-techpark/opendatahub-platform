// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: CC0-1.0

import { defineConfig } from 'vitest/config'

// Widgets are built one at a time by scripts/build.mjs; this file only configures the tests.
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts'],
    // The token sheet is read from the design system's own file; the chart sheet is compiled to check what it styles.
    css: { include: [/tokens\.css/, /chart\.css/] },
  },
})
