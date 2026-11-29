// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// One Vite build per widget: each must end as a single ES module without imports of its own,
// because Subresource Integrity covers the script that is loaded and nothing it imports.
import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const widgets = [['odh-timeseries-chart', 'src/timeseries-chart/index.ts']]

rmSync(`${root}dist`, { recursive: true, force: true })
for (const [tag, entry] of widgets) {
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      target: 'es2022',
      minify: true,
      lib: { entry, formats: ['es'], fileName: () => `${tag}.js` },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  })
}
