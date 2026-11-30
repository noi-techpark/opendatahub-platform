// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// One Vite build per widget: each must end as a single ES module without imports of its own,
// because Subresource Integrity covers the script that is loaded and nothing it imports.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build, transformWithEsbuild } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const widgets = [['odh-timeseries-chart', 'src/vue/timeseries-chart.ts']]

// Vue reads these at run time unless they are fixed here, and a browser has no `process`.
const define = {
  'process.env.NODE_ENV': '"production"',
  __VUE_OPTIONS_API__: 'false',
  __VUE_PROD_DEVTOOLS__: 'false',
  __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
}

rmSync(`${root}dist`, { recursive: true, force: true })
for (const [tag, entry] of widgets) {
  await build({
    root,
    configFile: false,
    logLevel: 'warn',
    define,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      target: 'es2022',
      minify: true,
      lib: { entry, formats: ['es'], fileName: () => `${tag}.js` },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  })
  // Vite leaves the whitespace of a library's ES output alone; the file is final here.
  const file = `${root}dist/${tag}.js`
  const { code } = await transformWithEsbuild(
    readFileSync(file, 'utf8'),
    file,
    {
      minify: true,
      format: 'esm',
      target: 'es2022',
    },
  )
  writeFileSync(file, code)
}
