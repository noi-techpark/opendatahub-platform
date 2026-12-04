import vue from '@vitejs/plugin-vue'
import { elementDefaultsFor } from '@opendatahub/config/node'
import { defineConfig, loadEnv } from 'vite'
import { environments } from './environments.ts'

// One ES module with Vue, the changelog components and their Tailwind styles inside and no import of
// its own, as a Subresource Integrity hash covers only the file it is set on. The default catalog API
// and discovery are baked in from environments.ts for the build's ELEMENT_ENVIRONMENT; preview only
// serves a finished build.
export default defineConfig(({ mode, isPreview }) => {
  const defaults = isPreview
    ? undefined
    : elementDefaultsFor(loadEnv(mode, process.cwd(), 'ELEMENT_'), environments)
  return {
    plugins: [vue()],
    define: {
      ...(defaults && {
        __CHANGELOG_DEFAULT_API_URL__: JSON.stringify(defaults.apiUrl),
        __CHANGELOG_DEFAULT_DISCOVERY_URL__: JSON.stringify(
          defaults.discoveryUrl,
        ),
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
        fileName: () => 'opendatahub-changelog.js',
      },
      cssCodeSplit: false,
      target: 'es2022',
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
    preview: { port: 5186, strictPort: true },
  }
})
