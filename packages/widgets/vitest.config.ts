// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: CC0-1.0

import { defineConfig } from 'vitest/config'

// Widgets are built one at a time by scripts/build.mjs; this file only configures the tests.
export default defineConfig({
  test: { environment: 'happy-dom', include: ['src/**/*.test.ts'] },
})
