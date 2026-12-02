import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { buildDefaultsFromEnv } from './build-defaults.ts'

// One ES module with Vue and the messages inside, loaded with <script type="module"> by the
// website. Component styles stay in the shadow root (`*.ce.vue`). The default catalog API and
// discovery are baked in from the environment's variables; preview only serves a finished build.
export default defineConfig(({ mode, isPreview }) => {
  const defaults = isPreview
    ? undefined
    : buildDefaultsFromEnv(loadEnv(mode, process.cwd(), 'SEARCH_ELEMENT_'))
  return {
    plugins: [vue()],
    define: {
      ...(defaults && {
        __SEARCH_DEFAULT_API_URL__: JSON.stringify(defaults.apiUrl),
        __SEARCH_DEFAULT_DISCOVERY_URL__: JSON.stringify(defaults.discoveryUrl),
      }),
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
  }
})
