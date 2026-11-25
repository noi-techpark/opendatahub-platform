import vue from '@vitejs/plugin-vue'
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite'

// Vite's minifier leaves the whitespace of a library's ES output alone. The file is final here, so
// one pass of esbuild minifies all of it.
function minifyWhitespace(): Plugin {
  return {
    name: 'minify-whitespace',
    apply: 'build',
    // After every renderChunk: Vite's own transpile step prints the code again, with its whitespace.
    async generateBundle(_, bundle) {
      for (const [name, output] of Object.entries(bundle)) {
        if (output.type !== 'chunk') continue
        const out = await transformWithEsbuild(output.code, name, {
          minify: true,
          format: 'esm',
          target: 'es2022',
        })
        output.code = out.code
      }
    },
  }
}

// One ES module with Vue, MapLibre and its worker inside and no import of its own, because a
// Subresource Integrity hash covers only the file it is set on. The shadow root carries the styles.
export default defineConfig({
  plugins: [vue(), minifyWhitespace()],
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'false',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  build: {
    lib: {
      entry: 'src/main.ts',
      formats: ['es'],
      fileName: () => 'odh-map-view.js',
    },
    cssCodeSplit: false,
    target: 'es2022',
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  preview: { port: 5185, strictPort: true },
})
