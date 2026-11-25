import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// One ES module with Vue, MapLibre and its worker inside and no import of its own, because a
// Subresource Integrity hash covers only the file it is set on. The shadow root carries the styles.
export default defineConfig({
  plugins: [vue()],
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
