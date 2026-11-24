import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// One ES module with Vue and the messages inside, loaded with <script type="module"> by the
// website. Component styles stay in the shadow root (`*.ce.vue`).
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
      fileName: () => 'odh-search.js',
    },
    cssCodeSplit: false,
    target: 'es2022',
  },
  preview: { port: 5184, strictPort: true },
})
